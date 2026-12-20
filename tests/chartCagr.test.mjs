import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const load = async (path) => {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(output).toString("base64")}`);
};

const { calculateVisibleCagr } = await load("../src/lib/chart/cagr.ts");
const cagrSource = await readFile(new URL("../src/lib/chart/cagr.ts", import.meta.url), "utf8");
const cagrModule = `data:text/javascript;base64,${Buffer.from(ts.transpileModule(cagrSource, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText).toString("base64")}`;
const comparisonSource = await readFile(new URL("../src/lib/chart/comparison.ts", import.meta.url), "utf8");
const comparisonOutput = ts.transpileModule(comparisonSource, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText.replace('"./cagr"', JSON.stringify(cagrModule));
const { calculateChartComparison, comparisonLineGeometry, reduceChartComparison } = await import(
  `data:text/javascript;base64,${Buffer.from(comparisonOutput).toString("base64")}`
);
const require = createRequire(import.meta.url);
const comparisonModule = `data:text/javascript;base64,${Buffer.from(comparisonOutput).toString("base64")}`;
const componentSource = await readFile(new URL("../src/components/security/charts/ChartComparison.tsx", import.meta.url), "utf8");
const componentOutput = ts.transpileModule(componentSource, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText
  .replace('"@/lib/chart/comparison"', JSON.stringify(comparisonModule))
  .replace('"react/jsx-runtime"', JSON.stringify(pathToFileURL(require.resolve("react/jsx-runtime")).href));
const { ChartComparison } = await import(`data:text/javascript;base64,${Buffer.from(componentOutput).toString("base64")}`);
const { getPriceChartHistory } = await load("../src/lib/chart/dateBounds.ts");
const { mergeLivePriceIntoHistory } = await load("../src/lib/livePrices.ts");
const { totalReturnsToChartHistory, mergeLivePriceIntoTotalReturns } = await load("../src/lib/totalReturn.ts");

const point = (date, average) => ({ id: date, date, average, open: average, close: average, high: average, low: average });
const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10);

test("CAGR uses the first and last visible chart values and elapsed calendar days", () => {
  const history = [point("2020-01-01", 100), point("2021-01-01", 110), point("2022-01-01", 121)];
  closeTo(calculateVisibleCagr(history), Math.pow(1.21, 365.25 / 731) - 1);
  closeTo(calculateVisibleCagr(history.slice(1)), Math.pow(1.1, 365.25 / 365) - 1);
  closeTo(calculateVisibleCagr([point("2021-01-01", 100), point("2022-01-01", 80)]), Math.pow(0.8, 365.25 / 365) - 1);
});

test("CAGR reports unavailable for invalid endpoints or durations", () => {
  const valid = point("2021-01-01", 100);
  for (const history of [
    [], [valid], [valid, point("2021-01-01", 120)],
    [point("bad-date", 100), point("2022-01-01", 120)],
    [point("2021-01-01", 0), point("2022-01-01", 120)],
    [valid, point("2022-01-01", -1)],
    [valid, point("2022-01-01", Infinity)],
  ]) assert.equal(calculateVisibleCagr(history), null);
  assert.equal(calculateVisibleCagr([valid, point("2022-01-01", 0)]), -1);
});

test("visible live price updates affect CAGR only when included in the chart window", () => {
  const history = [point("2020-01-01", 100), point("2021-01-01", 110), point("2022-01-01", 120)];
  const before = calculateVisibleCagr(history.slice(0, 2));
  const updated = mergeLivePriceIntoHistory(history, { price: 150 }, "2023-01-01");
  closeTo(calculateVisibleCagr(updated), Math.pow(1.5, 365.25 / 1096) - 1);
  assert.equal(calculateVisibleCagr(updated.slice(0, 2)), before);
  assert.equal(calculateVisibleCagr(getPriceChartHistory(updated, "", "2021-01-01")), before);
});

test("total-return CAGR uses the live-adjusted total-return series", () => {
  const points = [
    { date: "2020-01-01", value: 100, average: 80 },
    { date: "2021-01-01", value: 120, average: 100 },
  ];
  const history = totalReturnsToChartHistory(points);
  const updated = mergeLivePriceIntoTotalReturns(history, points[1], { price: 110 }, "2022-01-01");
  closeTo(calculateVisibleCagr(updated), Math.pow(1.32, 365.25 / 731) - 1);
});

test("comparison uses chronological endpoints for CAGR and absolute and relative gain in either direction", () => {
  const first = point("2021-01-01", 100);
  const second = point("2022-01-01", 80);
  const comparison = calculateChartComparison(first, second);
  assert.deepEqual(calculateChartComparison(second, first), comparison);
  assert.equal(comparison.absoluteGain, -20);
  closeTo(comparison.relativeGain, -0.2);
  closeTo(comparison.cagr, Math.pow(0.8, 365.25 / 365) - 1);
  assert.deepEqual(calculateChartComparison(point("2021-01-01", 0), second), {
    cagr: null, absoluteGain: 80, relativeGain: null,
  });
  assert.equal(calculateChartComparison(first, first), null);
  assert.equal(calculateChartComparison(point("invalid", 100), second), null);
});

test("comparison line angle uses pixel geometry and stays readable in reverse", () => {
  const first = { x: 10, y: 30 };
  const second = { x: 40, y: 10 };
  const line = comparisonLineGeometry(first, second);
  assert.deepEqual(comparisonLineGeometry(second, first), line);
  assert.equal(line.x, 25);
  assert.equal(line.y, 20);
  closeTo(line.length, Math.hypot(30, 20));
  closeTo(line.angle, Math.atan2(-20, 30) * 180 / Math.PI);
});

test("comparison locks only distinct points, stays fixed on release and clears on click", () => {
  const first = reduceChartComparison(null, { type: "start", first: "first" });
  assert.deepEqual(reduceChartComparison(first, { type: "lock" }), first);
  const same = reduceChartComparison(first, { type: "move", second: "first" });
  assert.deepEqual(reduceChartComparison(same, { type: "lock" }), same);
  const preview = reduceChartComparison(first, { type: "move", second: "second" });
  assert.equal(reduceChartComparison(preview, { type: "end" }), null);
  const locked = reduceChartComparison(preview, { type: "lock" });
  assert.deepEqual(reduceChartComparison(locked, { type: "end" }), locked);
  assert.deepEqual(reduceChartComparison(locked, { type: "move", second: "third" }), locked);
  assert.deepEqual(reduceChartComparison(locked, { type: "start", first: "third" }), locked);
  assert.equal(reduceChartComparison(locked, { type: "clear" }), null);
});

test("comparison displays values directly on an animated line without cards", () => {
  const first = { point: point("2022-01-01", 80), anchor: { x: 90, y: 30 } };
  const second = { point: point("2021-01-01", 100), anchor: { x: 10, y: 60 } };
  const markup = renderToStaticMarkup(React.createElement(ChartComparison, {
    first, second, currency: "USD", asTotalReturn: false,
  }));
  const percent = new Intl.NumberFormat(undefined, {
    style: "percent", signDisplay: "exceptZero", minimumFractionDigits: 2, maximumFractionDigits: 2,
  });
  assert.ok(markup.includes(`CAGR ${percent.format(calculateVisibleCagr([second.point, first.point]))}`));
  assert.ok(markup.includes(`-20 USD (${percent.format(-0.2)})`));
  assert.doesNotMatch(markup, /Absolute gain/);
  assert.match(markup, /chart-comparison-line/);
  assert.match(markup, /z-\[5\]/);
  assert.match(markup, /transform-origin:right/);
  assert.doesNotMatch(markup, /transition-\[/);
  assert.doesNotMatch(markup, /chart-selected-card/);
});
