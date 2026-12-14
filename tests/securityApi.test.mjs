import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const compile = async (path) => ts.transpileModule(
  await readFile(new URL(path, import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } },
).outputText;
const dataModule = (code) => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const shared = dataModule(await compile("../src/api/sharedRequest.ts"));
const auth = dataModule("export const authenticatedFetch = (...args) => globalThis.securityTestFetch(...args);");
const problems = dataModule(await compile("../src/api/problemDetails.ts"));
const feedbackModule = dataModule(await compile("../src/api/updateFeedback.ts"));
const source = (await compile("../src/api/securityApi.ts"))
  .replace('"./authenticatedFetch"', JSON.stringify(auth))
  .replace('"./problemDetails"', JSON.stringify(problems))
  .replace('"./sharedRequest"', JSON.stringify(shared))
  .replace('"./updateFeedback"', JSON.stringify(feedbackModule));
const { getSecurity, updateSecurity } = await import(dataModule(source));

test("security request sends all current settings as nested query values", async () => {
  let requestUrl;
  globalThis.securityTestFetch = async (url) => {
    requestUrl = url;
    return Response.json({ id: 42 });
  };
  try {
    await getSecurity(42, {
      dataSource: 0,
      plotType: 3,
      asTotalReturn: false,
      totalReturnBaseValue: 250,
      bounds: { startDate: "2025-01-01", endDate: null, start: 0, end: 42.5 },
    });
    const query = new URL(requestUrl, "http://localhost").searchParams;
    assert.deepEqual(Object.fromEntries(query), {
      id: "42",
      "asTotalReturn": "false",
      "totalReturnBaseValue": "250",
      "startDate": "2025-01-01",
      "start": "0",
      "end": "42.5",
    });
  } finally {
    delete globalThis.securityTestFetch;
  }
});

test("pending requests share only identical settings and detach aborted callers", async () => {
  const pending = [];
  globalThis.securityTestFetch = (url) => new Promise((resolve) => pending.push({ url, resolve }));
  const settings = { dataSource: 0, plotType: 0, asTotalReturn: true, totalReturnBaseValue: 100, bounds: null };
  const controller = new AbortController();
  try {
    const first = getSecurity(42, settings, controller.signal);
    const same = getSecurity(42, settings);
    const changed = getSecurity(42, { ...settings, bounds: {
      startDate: null, endDate: "2024-12-31", start: null, end: null,
    } });
    assert.equal(pending.length, 2);
    controller.abort();
    await assert.rejects(first, { name: "AbortError" });
    pending[1].resolve(Response.json({ id: 42, result: "bounded" }));
    pending[0].resolve(Response.json({ id: 42, result: "unbounded" }));
    assert.equal((await changed).result, "bounded");
    assert.equal((await same).result, "unbounded");
    const query = new URL(pending[1].url, "http://localhost").searchParams;
    assert.equal(query.get("totalReturnBaseValue"), "100");
    const rebased = getSecurity(42, { ...settings, totalReturnBaseValue: 50 });
    assert.equal(pending.length, 3);
    pending[2].resolve(Response.json({ id: 42 }));
    await rebased;
    assert.equal(query.get("asTotalReturn"), "true");
    assert.equal(query.get("endDate"), "2024-12-31");
    assert.equal(query.has("startDate"), false);
  } finally {
    delete globalThis.securityTestFetch;
  }
});

test("security requests surface unsuccessful responses", async () => {
  globalThis.securityTestFetch = async () => new Response(null, { status: 500 });
  try {
    await assert.rejects(getSecurity(42, {
      dataSource: 0, plotType: 0, asTotalReturn: false, totalReturnBaseValue: 100, bounds: null,
    }), /Unable to load security/);
  } finally {
    delete globalThis.securityTestFetch;
  }
});

test("a fresh security request does not reuse an older in-flight response", async () => {
  const pending = [];
  globalThis.securityTestFetch = (url, options) => new Promise((resolve) => pending.push({ resolve, options }));
  const settings = { dataSource: 0, plotType: 0, asTotalReturn: false, totalReturnBaseValue: 100, bounds: null };
  const controller = new AbortController();
  try {
    const older = getSecurity(42, settings);
    const fresh = getSecurity(42, settings, controller.signal, true);
    assert.equal(pending.length, 2);
    assert.equal(pending[1].options.signal, controller.signal);
    pending[1].resolve(Response.json({ id: 42, result: "updated" }));
    pending[0].resolve(Response.json({ id: 42, result: "old" }));
    assert.equal((await fresh).result, "updated");
    assert.equal((await older).result, "old");
  } finally {
    delete globalThis.securityTestFetch;
  }
});

test("update failures map to safe user messages without ids or raw server text", async () => {
  const problem = (body, status) => Response.json(body, {
    status,
    headers: { "Content-Type": "application/problem+json" },
  });
  const legacy = "The external API returned no price history after 2026-12-11 for security with ID '4'; nothing was updated.";
  const cases = [
    [problem({ code: "no_new_history", detail: "Technical text for ID '4'", traceId: "secret" }, 400), "info", /up to date/i],
    [problem({ code: "other_problem", detail: legacy }, 400), "error", /could not be completed/i],
    [problem({ detail: legacy }, 400), "error", /could not be completed/i],
    [new Response(`{"detail":"${legacy}`, { status: 400 }), "error", /could not be completed/i],
    [new Response(legacy, { status: 400 }), "info", /up to date/i],
    [problem({ detail: "The upstream failed for ID '4'." }, 503), "error", /unreachable/i],
    [new Response(null, { status: 503 }), "error", /unreachable/i],
    [new Response("Security with ID '4' has no usable last price history date", { status: 400 }), "error", /could not be completed/i],
    [new Response("System.Exception: secret stack trace", { status: 500 }), "error", /could not be completed/i],
  ];
  try {
    for (const [response, tone, pattern] of cases) {
      globalThis.securityTestFetch = async () => response;
      const error = await updateSecurity(4).then(() => null, (cause) => cause);
      assert.equal(error.feedback.tone, tone);
      assert.match(error.feedback.message, pattern);
      assert.doesNotMatch(error.message, /ID|secret|\d{4}-\d{2}-\d{2}|'4'/);
    }
    globalThis.securityTestFetch = async () => new Response(null, { status: 200 });
    await updateSecurity(4);
  } finally {
    delete globalThis.securityTestFetch;
  }
});