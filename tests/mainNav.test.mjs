import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const source = ts.transpileModule(await readFile(new URL("../src/lib/mainNav.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { activeMainNavItem } = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);

test("the active navigation item matches its path and sub-paths only", () => {
  assert.equal(activeMainNavItem("/dashboard"), "dashboard");
  assert.equal(activeMainNavItem("/watchlists"), "watchlists");
  assert.equal(activeMainNavItem("/watchlists/12"), "watchlists");
  assert.equal(activeMainNavItem("/watchlistsX"), null);
  assert.equal(activeMainNavItem("/security/3"), null);
  assert.equal(activeMainNavItem("/corrections"), null);
  assert.equal(activeMainNavItem(null), null);
});
