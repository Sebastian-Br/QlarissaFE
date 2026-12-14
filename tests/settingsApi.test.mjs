import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const compile = async (path) => ts.transpileModule(
  await readFile(new URL(path, import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } },
).outputText;
const dataModule = (code) => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const problems = dataModule(await compile("../src/api/problemDetails.ts"));
const api = await import(dataModule((await compile("../src/api/settingsApi.ts"))
  .replace('"./authenticatedFetch"', JSON.stringify(dataModule("export const authenticatedFetch = (...args) => globalThis.testSettingsFetch(...args);")))
  .replace('"./problemDetails"', JSON.stringify(problems))
  .replace('"./sharedRequest"', JSON.stringify(dataModule("export const sharedRequest = (_key, request) => request();")))));

test("updating graph settings sends only the camel-case dataSource", async () => {
  let request;
  globalThis.testSettingsFetch = async (url, options) => {
    request = { url, ...options };
    return new Response(null, { status: 200 });
  };
  const setting = { plotType: 1, asTotalReturn: true, bounds: null, dataSource: 0 };

  try {
    await api.updateGraphSetting(setting);
    assert.equal(request.method, "PUT");
    assert.deepEqual(JSON.parse(request.body), setting);
    assert.deepEqual(Object.keys(JSON.parse(request.body)).filter((key) => key.toLowerCase() === "datasource"), ["dataSource"]);
  } finally {
    delete globalThis.testSettingsFetch;
  }
});

test("settings errors surface a friendly message and keep the actual HTTP status", async () => {
  const cases = [
    [400, { errors: { changes: ["A setting value is invalid."] }, title: "Validation failed" }, "A setting value is invalid."],
    [409, { detail: "Conflicting changes.", status: 400 }, "Conflicting changes."],
    [413, { title: "Request is too large." }, "Request is too large."],
    [429, { traceId: "internal" }, "Unable to save display settings."],
  ];
  try {
    for (const [status, problem, message] of cases) {
      globalThis.testSettingsFetch = async () => Response.json(problem, {
        status,
        headers: { "Content-Type": "application/problem+json", "Retry-After": "5" },
      });
      await assert.rejects(api.syncDisplaySettings("desktop", []), (error) =>
        error instanceof api.SettingsApiError && error.status === status && error.message === message,
      );
    }
    globalThis.testSettingsFetch = async () => new Response("Legacy conflict", { status: 409 });
    await assert.rejects(api.syncDisplaySettings("desktop", []), { status: 409, message: "Legacy conflict" });
  } finally {
    delete globalThis.testSettingsFetch;
  }
});
