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
const problems = dataModule(await compile("../src/api/problemDetails.ts"));
const auth = dataModule("export const authenticatedFetch = (...args) => globalThis.correctionTestFetch(...args);");
const api = await import(dataModule((await compile("../src/api/dataCorrectionApi.ts"))
  .replace('"./authenticatedFetch"', JSON.stringify(auth))
  .replace('"./problemDetails"', JSON.stringify(problems))
  .replace('"./sharedRequest"', JSON.stringify(shared))));

async function withFetch(respond, run) {
  const calls = [];
  globalThis.correctionTestFetch = async (url, init = {}) => {
    calls.push({ url: new URL(url, "http://localhost"), init });
    return respond(calls.length);
  };
  try {
    await run(calls);
  } finally {
    delete globalThis.correctionTestFetch;
  }
}

test("create posts the kind-specific body and returns the new id", async () => {
  await withFetch(() => Response.json({ id: 17 }), async (calls) => {
    const request = {
      kind: "split",
      securityId: 3,
      dataPointDate: "2025-01-07",
      operation: "add",
      explanation: "Split is missing",
      proposedData: { date: "2025-01-07", splitRatio: 4 },
    };
    assert.equal(await api.createCorrectionRequest(request), 17);
    assert.equal(calls[0].url.pathname.endsWith("/api/DataCorrection/Create"), true);
    assert.equal(calls[0].init.method, "POST");
    assert.deepEqual(JSON.parse(calls[0].init.body), request);
  });
});

test("actions pass the id and other values as query parameters", async () => {
  await withFetch(() => new Response(null, { status: 200 }), async (calls) => {
    await api.setCorrectionFixCandidate(5, 2);
    await api.markCorrectionRequestSeen(5);
    await api.withdrawCorrectionRequest(5);
    assert.deepEqual(Object.fromEntries(calls[0].url.searchParams), { id: "5", revisionNumber: "2" });
    assert.equal(calls[1].url.pathname.endsWith("/api/DataCorrection/MarkSeen"), true);
    assert.equal(calls[1].init.body, undefined);
    assert.equal(calls[2].init.body, undefined);
  });
});

test("problem details become a DataCorrectionApiError with the status and detail", async () => {
  const problem = { status: 409, title: "Conflict", detail: "The request is already closed (Rejected)." };
  await withFetch(
    () => new Response(JSON.stringify(problem), { status: 409, headers: { "Content-Type": "application/problem+json" } }),
    async () => {
      await assert.rejects(api.addCorrectionMessage(5, "Hi"), (error) => {
        assert.equal(error.name, "DataCorrectionApiError");
        assert.equal(error.status, 409);
        assert.equal(error.message, "The request is already closed (Rejected).");
        return true;
      });
    },
  );
});

test("concurrent update summary polls share one request", async () => {
  const summary = {
    notificationCount: 3,
    updatedOwnRequestCount: 2,
    updatedOwnRequestIds: [4, 8],
    unseenPendingRequestCount: 1,
    unseenPendingRequestIds: [9],
  };
  await withFetch(() => Response.json(summary), async (calls) => {
    const [first, second] = await Promise.all([api.getCorrectionUpdateSummary(), api.getCorrectionUpdateSummary()]);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url.pathname.endsWith("/api/DataCorrection/UpdateSummary"), true);
    assert.deepEqual(first, summary);
    assert.deepEqual(second, first);
  });
});

test("list stamp polls the ListStamp endpoint", async () => {
  await withFetch(() => Response.json({ requestCount: 5, lastActivityAt: "2026-06-15T09:30:00Z" }), async (calls) => {
    const stamp = await api.getCorrectionListStamp();
    assert.equal(calls[0].url.pathname.endsWith("/api/DataCorrection/ListStamp"), true);
    assert.deepEqual(stamp, { requestCount: 5, lastActivityAt: "2026-06-15T09:30:00Z" });
  });
});
