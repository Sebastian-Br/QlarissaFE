import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const compile = async (path) => ts.transpileModule(
  await readFile(new URL(path, import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } },
).outputText;
const dataModule = (code) => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const model = dataModule(await compile("../src/models/MarketState.ts"));
const lib = dataModule((await compile("../src/lib/marketState.ts")).replace('"@/models/MarketState"', JSON.stringify(model)));
const shared = dataModule(await compile("../src/api/sharedRequest.ts"));
const auth = dataModule("export const authenticatedFetch = (...args) => globalThis.exchangeTestFetch(...args);");
const api = await import(dataModule((await compile("../src/api/exchangeApi.ts"))
  .replace('"@/lib/marketState"', JSON.stringify(lib))
  .replace('"./authenticatedFetch"', JSON.stringify(auth))
  .replace('"./sharedRequest"', JSON.stringify(shared))));
const { parseMarketStateHistory, parseObservedAt, marketStateLabels, marketStateTones, marketStateSegments } = await import(lib);

const sample = [
  { id: 2, state: "REGULAR", observedAtUtc: "2026-01-01T14:30:00Z" },
  { id: 1, state: "PRE", observedAtUtc: "2026-01-01T09:00:00Z" },
];

test("history request asks for the latest 10 by default and keeps backend order", async () => {
  let url;
  globalThis.exchangeTestFetch = async (requested) => {
    url = requested;
    return Response.json(sample);
  };
  try {
    const result = await api.getMarketStateHistory("NMS");
    const parsed = new URL(url, "http://localhost");
    assert.equal(parsed.pathname.endsWith("/api/Exchange/GetMarketStateHistory"), true);
    assert.deepEqual(Object.fromEntries(parsed.searchParams), { shortName: "NMS", count: "10" });
    assert.deepEqual(result.map((o) => o.state), ["REGULAR", "PRE"]);
  } finally {
    delete globalThis.exchangeTestFetch;
  }
});

test("exchange short names with reserved characters are encoded", async () => {
  let url;
  globalThis.exchangeTestFetch = async (requested) => {
    url = requested;
    return Response.json([]);
  };
  try {
    await api.getMarketStateHistory("A&B=C", 5);
    assert.equal(new URL(url, "http://localhost").searchParams.get("shortName"), "A&B=C");
    assert.equal(new URL(url, "http://localhost").searchParams.get("count"), "5");
  } finally {
    delete globalThis.exchangeTestFetch;
  }
});

test("failed responses and malformed payloads are errors rather than empty histories", async () => {
  for (const respond of [
    () => new Response("no", { status: 404 }),
    () => Response.json({ not: "an array" }),
    () => Response.json([{ id: 1, state: "OPEN", observedAtUtc: "2026-01-01T00:00:00Z" }]),
    () => Response.json([{ id: 1, state: "PRE", observedAtUtc: "yesterday" }]),
  ]) {
    globalThis.exchangeTestFetch = async () => respond();
    try {
      await assert.rejects(api.getMarketStateHistory("ERR" + Math.random()));
    } finally {
      delete globalThis.exchangeTestFetch;
    }
  }
});

test("every backend state has a label and tone; UTC timestamps are never read as local", () => {
  for (const state of ["PREPRE", "PRE", "REGULAR", "POST", "POSTPOST", "CLOSED"]) {
    assert.ok(marketStateLabels[state]);
    assert.ok(marketStateTones[state]);
  }
  assert.equal(parseObservedAt("2026-01-01T09:00:00").toISOString(), "2026-01-01T09:00:00.000Z");
  assert.equal(parseObservedAt("2026-01-01T09:00:00Z").toISOString(), "2026-01-01T09:00:00.000Z");
  assert.equal(parseMarketStateHistory([]).length, 0);
});

test("chart clips the preceding state to 48 hours and tracks transitions", () => {
  const now = Date.parse("2026-01-03T12:00:00Z");
  const observations = [
    { id: 4, state: "POST", observedAtUtc: "2026-01-04T00:00:00Z" },
    { id: 3, state: "REGULAR", observedAtUtc: "2026-01-03T08:00:00Z" },
    { id: 2, state: "PRE", observedAtUtc: "2026-01-02T09:00:00Z" },
    { id: 1, state: "CLOSED", observedAtUtc: "2025-12-30T00:00:00Z" },
  ];
  assert.deepEqual(marketStateSegments(observations, now, 2), [
    { observation: observations[3], start: Date.parse("2026-01-01T12:00:00Z"), end: Date.parse("2026-01-02T09:00:00Z"), previousState: undefined, observedInWindow: false },
    { observation: observations[2], start: Date.parse("2026-01-02T09:00:00Z"), end: Date.parse("2026-01-03T08:00:00Z"), previousState: "CLOSED", observedInWindow: true },
    { observation: observations[1], start: Date.parse("2026-01-03T08:00:00Z"), end: now, previousState: "PRE", observedInWindow: true },
  ]);
});

test("chart leaves unknown history blank and includes observations on the window boundary", () => {
  const now = Date.parse("2026-01-03T12:00:00Z");
  const boundary = { id: 1, state: "CLOSED", observedAtUtc: "2026-01-01T12:00:00Z" };
  const later = { id: 2, state: "PRE", observedAtUtc: "2026-01-02T12:00:00Z" };
  assert.equal(marketStateSegments([boundary], now, 2)[0].observedInWindow, true);
  assert.equal(marketStateSegments([later], now, 2)[0].start, Date.parse(later.observedAtUtc));
  assert.deepEqual(marketStateSegments([], now, 2), []);
  assert.deepEqual(marketStateSegments([{ ...later, observedAtUtc: "2026-01-04T00:00:00Z" }], now, 2), []);
});

test("configured day count changes the chart window and carries the preceding state", () => {
  const now = Date.parse("2026-01-05T12:00:00Z");
  const observation = { id: 1, state: "PRE", observedAtUtc: "2026-01-03T12:00:00Z" };
  const oneDay = marketStateSegments([observation], now, 1)[0];
  const threeDays = marketStateSegments([observation], now, 3)[0];
  assert.equal(oneDay.start, Date.parse("2026-01-04T12:00:00Z"));
  assert.equal(oneDay.observedInWindow, false);
  assert.equal(threeDays.start, Date.parse(observation.observedAtUtc));
  assert.equal(threeDays.observedInWindow, true);
});
