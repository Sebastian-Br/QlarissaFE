import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

async function compile(path, replacements = {}) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  let output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  for (const [from, to] of Object.entries(replacements)) output = output.replace(`"${from}"`, `"${to}"`);
  return `data:text/javascript;base64,${Buffer.from(output).toString("base64")}`;
}

const cagr = await compile("../src/lib/chart/cagr.ts");
const { calculateVisibleCagr } = await import(cagr);
const distributionModule = await compile("../src/lib/chart/distribution.ts", { "./cagr": cagr });
const {
  calculateSlidingDrawdowns, calculateSlidingGrowth, createDistribution, createKde, median,
  observedShares, windowValuesBetween,
} = await import(distributionModule);
const values = (windows) => windows.map((window) => window.value);
const cumulative = (observations, bandwidth, position, upperBound) =>
  createKde(observations, bandwidth, upperBound).cumulative(position);
const require = createRequire(import.meta.url);
const jsxRuntime = pathToFileURL(require.resolve("react/jsx-runtime")).href;
const react = pathToFileURL(require.resolve("react")).href;
const readoutModule = await compile("../src/components/security/charts/CumulativeReadout.tsx", {
  "react/jsx-runtime": jsxRuntime,
});
const { CumulativeReadout } = await import(readoutModule);
const mockSettings = `data:text/javascript;base64,${Buffer.from(`
  export const useDeviceProfile = () => "desktop";
  export const useDisplaySetting = (_profile, key) => [globalThis.__chartSettings[key] ?? globalThis.__chartSettings[key.split(".").at(-1)], () => {}];
`).toString("base64")}`;
const settingsHook = await compile("../src/hooks/useDistributionSettings.ts", { "@/hooks/useDisplaySetting": mockSettings });
const distributionChart = await compile("../src/components/security/charts/DistributionChart.tsx", {
  react,
  "react/jsx-runtime": jsxRuntime,
  "lucide-react": pathToFileURL(require.resolve("lucide-react")).href,
  "@/lib/axisTicks": await compile("../src/lib/axisTicks.ts"),
  "@/lib/chart/distribution": distributionModule,
  "./CumulativeReadout": readoutModule,
});
const windowHook = await compile("../src/hooks/useWindowValues.ts", {
  react,
  "@/lib/chart/distribution": distributionModule,
});
const loadChart = async (name) => (await import(await compile(`../src/components/security/charts/${name}.tsx`, {
  react,
  "react/jsx-runtime": jsxRuntime,
  "@/hooks/useDistributionSettings": settingsHook,
  "@/hooks/useWindowValues": windowHook,
  "@/lib/chart/cagr": cagr,
  "@/lib/chart/distribution": distributionModule,
  "./DistributionChart": distributionChart,
})))[name];
const GrowthDistributionChart = await loadChart("GrowthDistributionChart");
const DrawdownDistributionChart = await loadChart("DrawdownDistributionChart");
const point = (date, average) => ({ date, average });
const close = (actual, expected, tolerance = 1e-10) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`);

test("drawdowns are measured from the running peak inside each growth window", () => {
  const history = [
    point("2020-01-01", 200), point("2021-01-01", 100), point("2021-06-01", 150),
    point("2022-01-01", 75), point("2023-01-01", 90), point("2024-01-01", 120),
  ];
  const result = values(calculateSlidingDrawdowns(history, 24));
  assert.equal(result.length, calculateSlidingGrowth(history, 24).length);
  // 200 to 75, then 150 to 75 once the 200 peak has left the window, then no fall at all.
  assert.deepEqual(result.slice(0, 2), [-62.5, -50]);
  assert.equal(result.at(-1), 0);
  assert.equal(median([-5, -30, -10]), -10);
  assert.equal(median([-40, -10, -20, -30]), -25);
  assert.equal(median([]), null);
});

const monthly = Array.from({ length: 60 }, (_, index) =>
  point(new Date(Date.UTC(2018, index, 1)).toISOString().slice(0, 10), 100 + 40 * Math.sin(index / 3) + index));

test("cached windows between two dates equal the windows of the history cut to those dates", () => {
  for (const calculate of [calculateSlidingGrowth, calculateSlidingDrawdowns]) {
    const windows = calculate(monthly, 12);
    for (const [from, to] of [[0, 60], [7, 41], [30, 43], [30, 42], [59, 60]]) {
      const visible = monthly.slice(from, to);
      assert.deepEqual(
        windowValuesBetween(windows, visible[0].date, visible.at(-1).date),
        values(calculate(visible, 12)),
      );
    }
  }
});

test("the binned KDE matches the sum over every observation", () => {
  const observations = Array.from({ length: 2000 }, (_, index) => 60 * Math.sin(index * 12.9898) - 10);
  for (const bandwidth of [0.1, 3]) {
    const kde = createKde(observations, bandwidth);
    for (const position of [-55, -10.05, 0, 33.3]) {
      const exact = observations.reduce((sum, value) => sum + Math.exp(-0.5 * ((position - value) / bandwidth) ** 2), 0) /
        (observations.length * bandwidth * Math.sqrt(2 * Math.PI));
      close(kde.density(position), exact, exact * 1e-3);
    }
    // Far above every observation, all of them are counted.
    close(kde.cumulative(100), 1);
  }
});

test("an upper bound keeps buckets, density and likelihoods from passing it", () => {
  const result = createDistribution([0, 0], 5, 0);
  assert.deepEqual(result.buckets.map(({ lower, upper, count }) => [lower, upper, count]), [[-5, 0, 2]]);
  assert.equal(result.domainMax, 0);
  close(result.curve.at(-1).y, 2 / (5 * Math.sqrt(2 * Math.PI)));
  // Mirrored at zero, one standard deviation holds twice the single-sided tail.
  close(cumulative([0], 5, -5, 0), 0.3173105, 1e-6);
  assert.equal(cumulative([0], 5, 0, 0), 1);
  assert.equal(createDistribution([0, 0], 5, 0, true).curve.at(-1).y, 1);
});

test("the drawdown diagram marks the median and stops at zero", () => {
  globalThis.__chartSettings = { windowMonths: 24, bandwidthTenths: 50, showBuckets: true, syncZoom: false };
  const history = [
    point("2020-01-01", 100), point("2021-01-01", 60), point("2022-01-01", 120),
    point("2023-01-01", 130), point("2024-01-01", 150),
  ];
  try {
    const markup = renderToStaticMarkup(React.createElement(DrawdownDistributionChart, {
      history, visibleHistory: history, asTotalReturn: true,
    }));
    assert.match(markup, /24-month maximum drawdowns of total returns · 3.*windows/);
    assert.match(markup, /Median: 0%/);
    const labels = [...markup.matchAll(/translate-x-1\/2 whitespace-nowrap"[^>]+>(-?\d+)%</g)].map((match) => Number(match[1]));
    assert.equal(labels[0], -40);
    assert.equal(labels.at(-1), 0);
    assert.match(markup, /-5% to 0%/);
    assert.match(markup, /-40% to &lt;-35%/);
    // Drawdowns of -40%, 0% and 0%: the running total carries across the empty buckets and ends at 100%.
    assert.match(markup, />Cumulative likelihood</);
    const heights = [...markup.matchAll(/<rect[^>]* height="([^"]+)"[^>]* fill="#38bdf8"/g)].map((match) => Number(match[1]));
    assert.equal(heights.length, 8);
    for (const height of heights.slice(0, -1)) close(height, 230 / 3);
    close(heights.at(-1), 230);
    // Each chart reads its own settings.
    globalThis.__chartSettings["chart.drawdownDistribution.windowMonths"] = 12;
    const [growth, drawdown] = [GrowthDistributionChart, DrawdownDistributionChart].map((chart) =>
      renderToStaticMarkup(React.createElement(chart, { history, visibleHistory: history, asTotalReturn: true })));
    assert.match(growth, /24-month annualized/);
    assert.match(drawdown, /12-month maximum drawdowns/);
  } finally {
    delete globalThis.__chartSettings;
  }
});

test("cumulative likelihood integrates the Gaussian kernels, including their tails", () => {
  // One standard deviation around a single observation.
  close(cumulative([10], 5, 10), 0.5, 1e-6);
  close(cumulative([10], 5, 15), 0.8413447, 1e-6);
  close(cumulative([10], 5, 5), 0.1586553, 1e-6);
  close(cumulative([-100, 100], 1, 0), 0.5, 1e-6);
  assert.equal(cumulative([0], 1, -1000), 0);
  assert.equal(cumulative([0], 1, 1000), 1);
});

test("shares around the cursor are counted from the observations", () => {
  const sorted = [-30, -10, -10, 0, 40];
  assert.deepEqual(observedShares(sorted, -20), { below: 0.2, above: 0.8 });
  // Observations exactly at the position are neither below nor above it.
  assert.deepEqual(observedShares(sorted, -10), { below: 0.2, above: 0.4 });
  assert.deepEqual(observedShares(sorted, -31), { below: 0, above: 1 });
  assert.deepEqual(observedShares(sorted, 40), { below: 0.8, above: 0 });
  assert.deepEqual(createDistribution([5, -5, 0], 20).sorted, [-5, 0, 5]);
});

test("cumulative labels stay inside the plot and clear of the bucket label", () => {
  const positions = (fraction, keepClear = null) => {
    const markup = renderToStaticMarkup(React.createElement(CumulativeReadout, {
      fraction, plotWidth: 400, keepClear, value: "1%", below: "2%", above: "98%",
    }));
    return [...markup.matchAll(/style="left:([\d.]+)px;bottom:([\d.]+)px/g)].map(([, left, bottom]) => [Number(left), Number(bottom)]);
  };
  assert.deepEqual(positions(0.5), [[138, 6], [206, 6]]);
  assert.deepEqual(positions(0.5, { start: 180, end: 210 }), [[118, 6], [216, 6]]);
  assert.deepEqual(positions(0), [[6, 26], [6, 6]]);
  assert.deepEqual(positions(1), [[338, 6], [338, 26]]);
});

test("overlapping calendar windows use the first available endpoint and actual elapsed days", () => {
  const points = [
    point("2020-01-03", 100), point("2020-01-06", 120),
    point("2022-01-04", 121), point("2022-01-07", 150),
  ];
  const result = values(calculateSlidingGrowth(points, 24));
  assert.equal(result.length, 2);
  close(result[0], Math.expm1(Math.log(121 / 100) * 365.25 / 732) * 100);
  close(result[1], Math.expm1(Math.log(150 / 120) * 365.25 / 732) * 100);
  assert.deepEqual(calculateSlidingGrowth(points.slice(0, 2), 24), []);
});

test("month ends clamp to the last calendar day and invalid prices do not create outcomes", () => {
  const result = values(calculateSlidingGrowth([
    point("2020-02-29", 100), point("2021-02-28", 110),
    point("2022-02-28", 0), point("2023-02-28", -1),
  ], 12));
  assert.equal(result.length, 2);
  close(result[0], Math.expm1(Math.log(1.1) * 365.25 / 365) * 100);
  assert.equal(result[1], -100);
  assert.throws(() => calculateSlidingGrowth([], 0), RangeError);
});

test("five-point buckets are lower-inclusive, upper-exclusive and normalized", () => {
  const result = createDistribution([-10, -5, -0.01, 0, 4.999, 5, 10], 5);
  assert.deepEqual(result.buckets.map(({ lower, upper, count }) => [lower, upper, count]), [
    [-10, -5, 1], [-5, 0, 2], [0, 5, 2], [5, 10, 1], [10, 15, 1],
  ]);
  close(result.buckets.reduce((sum, bucket) => sum + bucket.likelihood, 0), 1);
  assert.equal(result.buckets.reduce((sum, bucket) => sum + bucket.count, 0), 7);
});

test("Gaussian KDE uses bandwidth in percentage points, including narrow peaks", () => {
  const result = createDistribution([0, 0, 1000], 0.1);
  const atZero = result.curve.find((point) => point.x === 0);
  close(atZero.y, 2 / (3 * 0.1 * Math.sqrt(2 * Math.PI)));
  assert.equal(createDistribution([], 5), null);
  assert.throws(() => createDistribution([1], 0), RangeError);
});

test("the horizontal domain spans exactly the occupied buckets regardless of bandwidth", () => {
  for (const bandwidth of [0.1, 20]) {
    const result = createDistribution([-7.3, -7, 5, 13.2], bandwidth);
    assert.equal(result.domainMin, -10);
    assert.equal(result.domainMax, 15);
    assert.equal(result.curve[0].x, -10);
    assert.equal(result.curve.at(-1).x, 15);
  }
});

test("the diagram aligns the growth ticks to bucket boundaries and scales the likelihood axis", () => {
  const history = [point("2020-01-01", 100), point("2022-01-01", 120), point("2024-01-01", 150)];
  globalThis.__chartSettings = { windowMonths: 24, bandwidthTenths: 50, showBuckets: true, syncZoom: false };
  const render = () => renderToStaticMarkup(React.createElement(GrowthDistributionChart, {
    history, visibleHistory: history.slice(1), asTotalReturn: true,
  }));
  try {
    const full = render();
    assert.match(full, /24-month annualized total returns.*2.*windows/);
    assert.match(full, />Annualized growth · 5 pp per bucket</);
    const distribution = createDistribution(values(calculateSlidingGrowth(history, 24)), 5);
    const boundaries = [...full.matchAll(/translate-x-1\/2 whitespace-nowrap"[^>]+>(-?\d+)%</g)].map((match) => Number(match[1]));
    const expected = [];
    for (let boundary = Math.ceil(distribution.domainMin / 5) * 5; boundary <= distribution.domainMax; boundary += 5) expected.push(boundary);
    assert.deepEqual(boundaries, expected);
    assert.match(full, /style="top:0%">55%/);
    const bar = full.match(/<rect[^>]* height="([^"]+)" fill="#38bdf8"/);
    assert.ok(bar);
    close(Number(bar[1]) / 230, 0.5 / 0.55);
    assert.doesNotMatch(full, /<title>/);
    const marker = full.match(/<line x1="([^"]+)" x2="\1" y1="0" y2="230"[^>]+stroke-dasharray=[^>]+class="text-amber-300"/);
    assert.ok(marker);
    close(Number(marker[1]) / 1000, (calculateVisibleCagr(history) * 100 - distribution.domainMin) / (distribution.domainMax - distribution.domainMin));
    globalThis.__chartSettings.syncZoom = true;
    globalThis.__chartSettings.showBuckets = false;
    const visible = render();
    assert.match(visible, /24-month annualized total returns.*1.*window/);
    assert.doesNotMatch(visible, /fill="#38bdf8"/);
    assert.equal(visible.includes("Bucket likelihood on the right."), false);
    assert.match(visible, /KDE density/);
    assert.match(visible, /CAGR: /);
    assert.match(visible, /stroke-dasharray=/);
    const outsideHistory = [
      point("2020-01-01", 100), point("2022-01-01", 110),
      point("2024-01-01", 121), point("2024-12-01", 1210),
    ];
    const outside = renderToStaticMarkup(React.createElement(GrowthDistributionChart, {
      history: outsideHistory, visibleHistory: outsideHistory, asTotalReturn: false,
    }));
    assert.match(outside, /CAGR: .*outside observed range/);
    assert.doesNotMatch(outside, /class="text-amber-300"/);
    // Growth of about +5% twice puts 0% on the left edge of the axis.
    assert.match(outside, /<line x1="0" x2="0" y1="0" y2="230" stroke="#94a3b8"/);
    const zeroLine = /<line x1="([^"]+)" x2="\1" y1="0" y2="230" stroke="#94a3b8"/;
    const renderHistory = (history) => renderToStaticMarkup(React.createElement(GrowthDistributionChart, {
      history, visibleHistory: history, asTotalReturn: false,
    }));
    // Yearly growth of about -12% and +26% spans -15% to 30%, so 0% lies a third of the way in.
    const mixed = renderHistory([point("2019-01-01", 100), point("2021-01-01", 77), point("2023-01-01", 123)]);
    close(Number(mixed.match(zeroLine)[1]), 1000 / 3);
    const gains = renderHistory([point("2019-01-01", 100), point("2021-01-01", 130), point("2023-01-01", 170)]);
    assert.doesNotMatch(gains, zeroLine);
    const wideHistory = [point("2020-01-01", 100), point("2020-01-02", 1), point("2022-01-01", 50), point("2022-01-02", 100000)];
    const wide = renderToStaticMarkup(React.createElement(GrowthDistributionChart, {
      history: wideHistory, visibleHistory: wideHistory, asTotalReturn: false,
    }));
    const wideLabels = [...wide.matchAll(/translate-x-1\/2 whitespace-nowrap"[^>]+>(-?[\d,.]+)%</g)].map((match) => Number(match[1].replaceAll(/[,.](?=\d{3})/g, "")));
    assert.ok(wideLabels.length > 1000);
    assert.ok(wideLabels.every((value, index) => index === 0 || value - wideLabels[index - 1] === 5));
  } finally {
    delete globalThis.__chartSettings;
  }
});

test("the diagram draws the outermost bucket bars at full width", () => {
  globalThis.__chartSettings = { windowMonths: 12, bandwidthTenths: 50, showBuckets: true, syncZoom: false };
  // Yearly growth of about -12% and +26% occupies the buckets from -15% to -10% and from 25% to 30%.
  const history = [point("2021-01-01", 100), point("2022-01-01", 88), point("2023-01-01", 111)];
  const markup = renderToStaticMarkup(React.createElement(GrowthDistributionChart, {
    history, visibleHistory: history, asTotalReturn: false,
  }));
  const bars = [...markup.matchAll(/<rect x="([^"]+)"[^>]* width="([^"]+)"[^>]* fill="#38bdf8"/g)]
    .map(([, x, width]) => [Number(x), Number(width)]);
  const bucketWidth = 1000 * 5 / 45;
  assert.equal(bars.length, 2);
  for (const [, width] of bars) close(width, bucketWidth);
  close(bars[0][0], 0);
  close(bars[1][0] + bars[1][1], 1000);
});
