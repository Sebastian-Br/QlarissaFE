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
const auth = dataModule("export const authenticatedFetch = (...args) => globalThis.storeTestFetch(...args);");
const problems = dataModule(await compile("../src/api/problemDetails.ts"));
const api = await import(dataModule((await compile("../src/api/settingsApi.ts"))
  .replace('"./authenticatedFetch"', JSON.stringify(auth))
  .replace('"./problemDetails"', JSON.stringify(problems))
  .replace('"./sharedRequest"', JSON.stringify(shared))));
const { GraphSettingsStore } = await import(dataModule(await compile("../src/lib/graphSettingsStore.ts")));

const SOURCES = [0, 1];
const security = { dataSource: 0, plotType: 0, asTotalReturn: true, totalReturnBaseValue: 50, bounds: null };
const dividends = { dataSource: 1, plotType: 0, isSynchronizedWithSecurityGraph: false, bounds: null };

function stubFetch(handler) {
  const urls = [];
  globalThis.storeTestFetch = async (url) => {
    urls.push(url);
    return handler(url);
  };
  return urls;
}

test("settings request lists each requested source once, in a stable order", async () => {
  const urls = stubFetch(() => Response.json([]));
  try {
    await api.getGraphSettings([1, 0, 1]);
    assert.match(urls[0], /\/api\/Settings\/GetGraphSettings\?dataSources=0&dataSources=1$/);
    assert.deepEqual(await api.getGraphSettings([]), []);
    assert.equal(urls.length, 1);
  } finally {
    delete globalThis.storeTestFetch;
  }
});

test("a stock page issues one settings request, even when mounted twice and read by a late chart", async () => {
  const urls = stubFetch(() => Response.json([security, dividends]));
  try {
    const store = new GraphSettingsStore();
    // Two loads model React StrictMode's double effect; the first is aborted.
    const first = new AbortController();
    const firstLoad = store.load(SOURCES, api.getGraphSettings, first.signal);
    first.abort();
    await store.load(SOURCES, api.getGraphSettings, new AbortController().signal);
    await firstLoad;
    assert.equal(urls.length, 1);
    assert.equal(store.getState(), "ready");
    // A chart mounted after the load reads the snapshot without another request.
    assert.deepEqual(store.get(1), dividends);
    assert.deepEqual(store.get(0), security);
    assert.equal(urls.length, 1);
  } finally {
    delete globalThis.storeTestFetch;
  }
});

test("recorded saves reach charts that mount later and a new page instance never reuses another store", async () => {
  const urls = stubFetch(() => Response.json([security, dividends]));
  try {
    const store = new GraphSettingsStore();
    await store.load(SOURCES, api.getGraphSettings, new AbortController().signal);
    const changed = { ...dividends, bounds: { startDate: "2025-01-01", endDate: null, start: null, end: null } };
    store.record(changed);
    assert.deepEqual(store.get(1), changed);

    const otherAccount = new GraphSettingsStore();
    assert.equal(otherAccount.getState(), "loading");
    assert.equal(otherAccount.get(1), undefined);
    await otherAccount.load(SOURCES, api.getGraphSettings, new AbortController().signal);
    assert.equal(urls.length, 2);
    assert.deepEqual(otherAccount.get(1), dividends);
  } finally {
    delete globalThis.storeTestFetch;
  }
});

test("failed or aborted loads report the error only for the current load and keep state out of ready", async () => {
  const originalError = console.error;
  console.error = () => {};
  stubFetch(() => new Response("boom", { status: 500 }));
  try {
    const store = new GraphSettingsStore();
    await store.load(SOURCES, api.getGraphSettings, new AbortController().signal);
    assert.equal(store.getState(), "error");

    const aborted = new AbortController();
    const pending = store.load(SOURCES, api.getGraphSettings, aborted.signal);
    aborted.abort();
    await pending;
    assert.equal(store.getState(), "loading");
  } finally {
    console.error = originalError;
    delete globalThis.storeTestFetch;
  }
});
