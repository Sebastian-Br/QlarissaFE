import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const compile = async (path, replacements = {}) => {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  let output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ES2022,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  for (const [from, to] of Object.entries(replacements))
    output = output.replaceAll(`"${from}"`, `"${to}"`);
  return `data:text/javascript;base64,${Buffer.from(output).toString("base64")}`;
};

const require = createRequire(import.meta.url);
const securityUrl = await compile("../src/models/Security.ts");
const formattingUrl = await compile("../src/lib/formatting.ts", { "@/models/Security": securityUrl });
const summaryUrl = await compile("../src/components/security/PriceSummary.tsx", {
  "@/lib/formatting": formattingUrl,
  "lucide-react": pathToFileURL(require.resolve("lucide-react")).href,
  "react/jsx-runtime": pathToFileURL(require.resolve("react/jsx-runtime")).href,
});
const { PriceSummary } = await import(summaryUrl);

test("updating disables the action and announces the spinning progress indicator", () => {
  const props = {
    security: { price: 42, currency: { symbol: "USD" }, priceLastUpdatedTime: "2026-01-02T00:00:00Z" },
    livePrice: null,
    liveTimestamp: null,
    liveUpdatesUnavailable: false,
    updateFeedback: null,
    onUpdate: () => {},
  };
  const updating = renderToStaticMarkup(React.createElement(PriceSummary, { ...props, isUpdating: true }));
  const idle = renderToStaticMarkup(React.createElement(PriceSummary, { ...props, isUpdating: false }));
  assert.match(updating, /disabled=""/);
  assert.match(updating, /motion-safe:animate-spin/);
  assert.match(updating, /role="status">Updating security/);
  assert.match(updating, />Update<\/button>/);
  assert.doesNotMatch(updating, />Updating\.\.\.<\/button>/);
  assert.doesNotMatch(idle, /disabled=""|animate-spin|Updating security/);
  assert.match(idle, />Update<\/button>/);
});
