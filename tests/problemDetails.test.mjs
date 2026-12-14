import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const compile = async (path) => ts.transpileModule(
  await readFile(new URL(path, import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } },
).outputText;
const dataModule = (code) => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const { readApiFailure } = await import(dataModule(await compile("../src/api/problemDetails.ts")));
const { checkUsernameAvailability, checkEmailAvailability } = await import(dataModule(
  (await compile("../src/api/accountApi.ts")).replace(
    '"./authenticatedFetch"', JSON.stringify(dataModule("export function clearAccessToken() {}")),
  ),
));

const problem = (body, status = 400) => Response.json(body, {
  status,
  headers: { "Content-Type": "Application/Problem+Json; charset=utf-8" },
});

test("account problem details preserve multiline registration and login messages", async () => {
  const registration = "Username is already taken.\nEmail is already registered.";
  assert.equal((await readApiFailure(problem({ detail: registration, title: "Bad Request" }))).message, registration);
  const login = "Invalid username or password.";
  assert.equal((await readApiFailure(problem({ detail: login, traceId: "internal" }, 401))).message, login);
  assert.equal((await readApiFailure(Response.json([login], { status: 401 }))).message, login);
  assert.equal((await readApiFailure(new Response(registration, { status: 400 }))).message, registration);
});

test("account availability failures are not mistaken for taken values", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => problem({ detail: "Invalid request." }));
  await assert.rejects(checkUsernameAvailability("name"), /Unable to check username availability/);
  await assert.rejects(checkEmailAvailability("name@example.com"), /Unable to check email availability/);

  fetch.mock.mockImplementation(async () => Response.json({ available: false }));
  assert.deepEqual(await checkUsernameAvailability("name"), { available: false });
});

test("validation uses distinct usable messages without displaying property names or metadata", async () => {
  const failure = await readApiFailure(problem({
    title: "Validation failed",
    detail: "Please review the form.",
    traceId: "internal",
    errors: {
      "Request.PascalCase": ["First error", null, "", "First error"],
      second: ["Second error"],
      badShape: "Ignore this",
    },
  }));
  assert.equal(failure.message, "Please review the form.\nFirst error\nSecond error");
});

test("optional fields and unusable response bodies leave room for caller fallbacks", async () => {
  assert.equal((await readApiFailure(problem({ detail: " ", title: "Bad request" }))).message, "Bad request");
  assert.equal((await readApiFailure(problem({ code: "test", traceId: "internal" }))).message, undefined);
  for (const response of [
    new Response(null, { status: 400 }),
    new Response('{"detail":', { status: 400, headers: { "Content-Type": "application/problem+json" } }),
    new Response("<html>Proxy error</html>", { status: 502 }),
  ]) {
    assert.equal((await readApiFailure(response)).message, undefined);
  }
});
