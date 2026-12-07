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
const { parseMarketStateHistory, parseObservedAt, marketStateLabels, marketStateTones } = await import(lib);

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
