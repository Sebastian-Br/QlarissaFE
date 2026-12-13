import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const compile = async (path) => ts.transpileModule(
  await readFile(new URL(path, import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } },
).outputText;
const {
  isValidTotalReturnBaseValue,
  latestTotalReturnPoint,
  mergeLivePriceIntoTotalReturns,
  totalReturnsToChartHistory,
} = await import(`data:text/javascript;base64,${Buffer.from(await compile("../src/lib/totalReturn.ts")).toString("base64")}`);

const points = [
  { date: "2025-01-01", value: 100, average: 50 },
  { date: "2025-01-02", value: 104, average: 50 },
  { date: "2025-01-03", value: 114.4, average: 55 },
];
const update = (price, timestamp = "2025-01-04T15:00:00Z") => ({ symbol: "X", timestamp, price });

test("base value must be finite and positive", () => {
  assert.equal(isValidTotalReturnBaseValue(100), true);
  for (const value of [0, -1, Number.NaN, Infinity])
    assert.equal(isValidTotalReturnBaseValue(value), false);
});

test("chart history preserves the underlying average and finds the latest point", () => {
  const chart = totalReturnsToChartHistory(points);
  assert.deepEqual(chart.map((point) => point.average), [100, 104, 114.4]);
  assert.deepEqual(chart.map((point) => point.underlyingPrice), [50, 50, 55]);
  assert.equal(chart[0].high, 100);
  assert.deepEqual(totalReturnsToChartHistory(undefined), []);
  assert.equal(latestTotalReturnPoint([points[1], points[2], points[0]]).date, "2025-01-03");
  assert.equal(latestTotalReturnPoint([]), null);
});

test("live points are appended without changing existing points", () => {
  const anchor = points[2];
  let history = totalReturnsToChartHistory(points);
  history = mergeLivePriceIntoTotalReturns(history, anchor, update(60), "2025-01-04");
  assert.equal(history.length, 4);
  assert.ok(Math.abs(history[3].average - 114.4 * 60 / 55) < 1e-9);
  assert.equal(history[3].underlyingPrice, 60);
  const firstUpdate = history;
  history = mergeLivePriceIntoTotalReturns(history, anchor, update(66), "2025-01-04");
  assert.equal(history, firstUpdate);
  assert.ok(Math.abs(history[3].average - 114.4 * 60 / 55) < 1e-9);
  assert.equal(history[3].underlyingPrice, 60);
  assert.equal(history[2].average, 114.4);
});

test("live updates on existing or older dates, and invalid updates, are ignored", () => {
  const history = totalReturnsToChartHistory(points);
  const sameDay = mergeLivePriceIntoTotalReturns(history, points[2], update(110, "2025-01-03T15:00:00Z"), "2025-01-03");
  assert.equal(sameDay, history);
  assert.equal(mergeLivePriceIntoTotalReturns(history, points[2], update(60), "2025-01-02"), history);
  const newer = mergeLivePriceIntoTotalReturns(history, points[2], update(60), "2025-01-05");
  assert.equal(mergeLivePriceIntoTotalReturns(newer, points[2], update(60), "2025-01-04"), newer);
  assert.equal(mergeLivePriceIntoTotalReturns([], null, update(60), "2025-01-04").length, 0);
  assert.equal(mergeLivePriceIntoTotalReturns(history, points[2], update(Number.NaN), "2025-01-04"), history);
});

const { roundTickValue, formatTickValue } = await import(`data:text/javascript;base64,${Buffer.from(await compile("../src/lib/axisTicks.ts")).toString("base64")}`);
const { withDefaultTotalReturnBase } = await import(`data:text/javascript;base64,${Buffer.from(await compile("../src/lib/totalReturn.ts")).toString("base64")}`);

test("omitted legacy base defaults to 100 but explicit invalid bases are preserved", () => {
  assert.equal(withDefaultTotalReturnBase({}).totalReturnBaseValue, 100);
  assert.equal(withDefaultTotalReturnBase({ totalReturnBaseValue: null }).totalReturnBaseValue, 100);
  for (const value of [0, -5, Number.NaN])
    assert.ok(Object.is(withDefaultTotalReturnBase({ totalReturnBaseValue: value }).totalReturnBaseValue, value));
  assert.equal(withDefaultTotalReturnBase({ totalReturnBaseValue: 7 }).totalReturnBaseValue, 7);
});

test("axis ticks stay distinct for small positive bases", () => {
  const max = 1.2;
  const labels = [0, 0.25, 0.5, 0.75, 1].map((ratio) => formatTickValue(roundTickValue(max * ratio)));
  assert.equal(new Set(labels).size, 5);
  assert.equal(roundTickValue(0.3), 0.3);
  assert.equal(roundTickValue(1234.5), 1230);
  assert.equal(formatTickValue(0), "0");
  assert.equal(formatTickValue(250), "250");
  assert.notEqual(formatTickValue(0.005), "0");
});
