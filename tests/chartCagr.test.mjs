import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const load = async (path) => {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(output).toString("base64")}`);
};

const { calculateVisibleCagr } = await load("../src/lib/chart/cagr.ts");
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
