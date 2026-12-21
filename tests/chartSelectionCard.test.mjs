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
const { ChartCrosshair, ChartHoverLabels, ChartSelectedPriceCard } = await import(chartUrl);
const { numberFormatter } = await import(formattingUrl);

const props = {
  anchor: { x: 100, y: 200, axisX: 0, axisY: 0 },
  chartWidth: 400,
  cardDistance: 30,
  point: { date: "2026-01-02", average: 100, high: 125, low: 90 },
  security: { currency: { symbol: "USD" } },
};

test("comparison crosshairs keep axis dots while upgrading locked point markers", () => {
  const anchor = { x: 100, y: 200, axisX: 20, axisY: 300 };
  const render = (selected) => renderToStaticMarkup(
    React.createElement(ChartCrosshair, { anchor, showMarker: true, selected }),
  );
  for (const selected of [false, true]) {
    const html = render(selected);
    assert.match(html, /left:100px;top:300px/);
    assert.match(html, /left:20px;top:200px/);
    assert.match(html, /left:100px;top:200px/);
    assert.equal(html.includes("chart-point-select"), selected);
  }
});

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

test("total-return selection shows the underlying price separately from the return", () => {
  const html = renderToStaticMarkup(
    React.createElement(ChartSelectedPriceCard, {
      ...props,
      point: { ...props.point, underlyingPrice: 55 },
      asTotalReturn: true,
    }),
  ).replaceAll("<!-- -->", "");
  assert.doesNotMatch(html, /High|Low/);
  assert.match(html, />Return<\/span> <span[^>]*>100<\/span>/);
  assert.match(html, />Price<\/span>/);
  assert.match(html, />USD 55<\/span>/);
});

test("total-return selection handles zero and unavailable underlying prices", () => {
  for (const [underlyingPrice, expected] of [[0, "USD 0"], [undefined, "N/A"], [NaN, "N/A"]]) {
    const html = renderToStaticMarkup(
      React.createElement(ChartSelectedPriceCard, {
        ...props,
        point: { ...props.point, underlyingPrice },
        asTotalReturn: true,
      }),
    );
    assert.ok(html.includes(`>${expected}</span>`));
  }
});

test("selection expands from the highlighted position near the chart edge", () => {
  const html = renderToStaticMarkup(
    React.createElement(ChartSelectedPriceCard, {
      ...props,
      anchor: { ...props.anchor, x: 1, y: 60 },
      asTotalReturn: false,
    }),
  );
  assert.match(html, /left:80px;top:30px/);
  assert.match(html, /--chart-card-start-x:-26px/);
});

test("highlighted and selected cards respect distance above the chart", () => {
  const anchor = { ...props.anchor, y: 20 };
  const selected = renderToStaticMarkup(
    React.createElement(ChartSelectedPriceCard, { ...props, anchor, cardDistance: 50, asTotalReturn: false }),
  );
  const highlighted = renderToStaticMarkup(
    React.createElement(ChartHoverLabels, {
      anchor,
      chartWidth: props.chartWidth,
      cardDistance: 50,
      date: new Date("2026-01-02T00:00:00Z"),
      valueLabel: "100",
      showTimeHoverCard: false,
    }),
  );
  assert.match(selected, /top:-30px/);
  assert.match(highlighted, /top:-30px/);
});
