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
  for (const [from, to] of Object.entries(replacements)) {
    output = output.replaceAll(`"${from}"`, `"${to}"`);
  }
  return `data:text/javascript;base64,${Buffer.from(output).toString("base64")}`;
};

const securityUrl = await compile("../src/models/Security.ts");
const formattingUrl = await compile("../src/lib/formatting.ts", {
  "@/models/Security": securityUrl,
});
const jsxRuntimeUrl = pathToFileURL(createRequire(import.meta.url).resolve("react/jsx-runtime")).href;
const chartUrl = await compile("../src/components/security/charts/ChartHover.tsx", {
  "@/lib/formatting": formattingUrl,
  "react/jsx-runtime": jsxRuntimeUrl,
});
const { ChartSelectedPriceCard } = await import(chartUrl);
const { numberFormatter } = await import(formattingUrl);

const props = {
  anchor: { x: 100, y: 200, axisX: 0, axisY: 0 },
  chartWidth: 400,
  cardDistance: 30,
  point: { date: "2026-01-02", average: 100, high: 125, low: 90 },
  security: { currency: { symbol: "USD" } },
};

test("price selection shows the high above the low without repeating currency", () => {
  const html = renderToStaticMarkup(
    React.createElement(ChartSelectedPriceCard, { ...props, asTotalReturn: false }),
  ).replaceAll("<!-- -->", "");
  assert.match(html, />USD<\/span> <span[^>]*>100<\/span>/);
  const high = html.indexOf(">High</span>");
  const low = html.indexOf(">Low</span>");
  assert.ok(high >= 0 && low > high);
  assert.ok(html.includes(`>${numberFormatter.format(125)}</span>`));
  assert.ok(html.includes(`>${numberFormatter.format(90)}</span>`));
  assert.equal((html.match(/USD/g) ?? []).length, 1);
});

test("total-return selection omits high, low, and currency", () => {
  const html = renderToStaticMarkup(
    React.createElement(ChartSelectedPriceCard, { ...props, asTotalReturn: true }),
  );
  assert.doesNotMatch(html, /High|Low|USD/);
  assert.match(html, />100<\/span>/);
});
