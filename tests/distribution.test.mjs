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
const distributionModule = await compile("../src/lib/chart/growthDistribution.ts", { "./cagr": cagr });
const { calculateSlidingGrowth, createGrowthDistribution, kdeCumulativeLikelihood } = await import(distributionModule);
const readoutModule = await compile("../src/components/security/charts/GrowthCumulativeReadout.tsx", {
  "react/jsx-runtime": pathToFileURL(createRequire(import.meta.url).resolve("react/jsx-runtime")).href,
});
const { GrowthCumulativeReadout } = await import(readoutModule);
const point = (date, average) => ({ date, average });
const close = (actual, expected, tolerance = 1e-10) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`);

test("cumulative likelihood integrates the Gaussian kernels, including their tails", () => {
  // One standard deviation around a single observation.
  close(kdeCumulativeLikelihood([10], 5, 10), 0.5, 1e-6);
  close(kdeCumulativeLikelihood([10], 5, 15), 0.8413447, 1e-6);
  close(kdeCumulativeLikelihood([10], 5, 5), 0.1586553, 1e-6);
  close(kdeCumulativeLikelihood([-100, 100], 1, 0), 0.5, 1e-6);
  assert.equal(kdeCumulativeLikelihood([0], 1, -1000), 0);
  assert.equal(kdeCumulativeLikelihood([0], 1, 1000), 1);
});

test("cumulative labels stay inside the plot and clear of the bucket label", () => {
  const positions = (fraction, keepClear = null) => {
    const markup = renderToStaticMarkup(React.createElement(GrowthCumulativeReadout, {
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
  const result = calculateSlidingGrowth(points, 24);
  assert.equal(result.length, 2);
  close(result[0], Math.expm1(Math.log(121 / 100) * 365.25 / 732) * 100);
  close(result[1], Math.expm1(Math.log(150 / 120) * 365.25 / 732) * 100);
  assert.deepEqual(calculateSlidingGrowth(points.slice(0, 2), 24), []);
});

test("month ends clamp to the last calendar day and invalid prices do not create outcomes", () => {
  const result = calculateSlidingGrowth([
    point("2020-02-29", 100), point("2021-02-28", 110),
    point("2022-02-28", 0), point("2023-02-28", -1),
  ], 12);
  assert.equal(result.length, 2);
  close(result[0], Math.expm1(Math.log(1.1) * 365.25 / 365) * 100);
  assert.equal(result[1], -100);
  assert.throws(() => calculateSlidingGrowth([], 0), RangeError);
});

test("five-point buckets are lower-inclusive, upper-exclusive and normalized", () => {
  const result = createGrowthDistribution([-10, -5, -0.01, 0, 4.999, 5, 10], 5);
  assert.deepEqual(result.buckets.map(({ lower, upper, count }) => [lower, upper, count]), [
    [-10, -5, 1], [-5, 0, 2], [0, 5, 2], [5, 10, 1], [10, 15, 1],
  ]);
  close(result.buckets.reduce((sum, bucket) => sum + bucket.likelihood, 0), 1);
  assert.equal(result.buckets.reduce((sum, bucket) => sum + bucket.count, 0), 7);
});

test("Gaussian KDE uses bandwidth in percentage points, including narrow peaks", () => {
  const result = createGrowthDistribution([0, 0, 1000], 0.1);
  const atZero = result.density.find((point) => point.x === 0);
  close(atZero.y, 2 / (3 * 0.1 * Math.sqrt(2 * Math.PI)));
  assert.equal(createGrowthDistribution([], 5), null);
  assert.throws(() => createGrowthDistribution([1], 0), RangeError);
});

test("the horizontal domain spans exactly the occupied buckets regardless of bandwidth", () => {
  for (const bandwidth of [0.1, 20]) {
    const result = createGrowthDistribution([-7.3, -7, 5, 13.2], bandwidth);
    assert.equal(result.domainMin, -10);
    assert.equal(result.domainMax, 15);
    assert.equal(result.density[0].x, -10);
    assert.equal(result.density.at(-1).x, 15);
  }
});

test("the diagram aligns the growth ticks to bucket boundaries and scales the likelihood axis", async () => {
  const require = createRequire(import.meta.url);
  const mockSettings = `data:text/javascript;base64,${Buffer.from(`
    export const useDeviceProfile = () => "desktop";
    export const useDisplaySetting = (_profile, key) => [globalThis.__growthSettings[key], () => {}];
  `).toString("base64")}`;
  const component = await compile("../src/components/security/charts/GrowthDistributionChart.tsx", {
    react: pathToFileURL(require.resolve("react")).href,
    "react/jsx-runtime": pathToFileURL(require.resolve("react/jsx-runtime")).href,
    "lucide-react": pathToFileURL(require.resolve("lucide-react")).href,
    "@/hooks/useDisplaySetting": mockSettings,
    "@/lib/axisTicks": await compile("../src/lib/axisTicks.ts"),
    "@/lib/chart/cagr": cagr,
    "@/lib/chart/growthDistribution": distributionModule,
    "./GrowthCumulativeReadout": readoutModule,
  });
  const { GrowthDistributionChart } = await import(component);
  const history = [point("2020-01-01", 100), point("2022-01-01", 120), point("2024-01-01", 150)];
  globalThis.__growthSettings = {
    "chart.growthDistribution.windowMonths": 24,
    "chart.growthDistribution.bandwidthTenths": 50,
    "chart.growthDistribution.showBuckets": true,
    "chart.growthDistribution.syncZoom": false,
  };
  const render = () => renderToStaticMarkup(React.createElement(GrowthDistributionChart, {
    history, visibleHistory: history.slice(1), asTotalReturn: true,
  }));
  try {
    const full = render();
    assert.match(full, /24-month annualized total returns.*2.*windows/);
    assert.match(full, />Annualized growth · 5 pp per bucket</);
    const distribution = createGrowthDistribution(calculateSlidingGrowth(history, 24), 5);
    const boundaries = [...full.matchAll(/translate-x-1\/2 whitespace-nowrap"[^>]+>(-?\d+)%</g)].map((match) => Number(match[1]));
    const expected = [];
    for (let boundary = Math.ceil(distribution.domainMin / 5) * 5; boundary <= distribution.domainMax; boundary += 5) expected.push(boundary);
    assert.deepEqual(boundaries, expected);
    assert.match(full, /style="top:0%">55%/);
    const bar = full.match(/<rect[^>]* height="([^"]+)" fill="#38bdf8"/);
    assert.ok(bar);
    close(Number(bar[1]) / 230, 0.5 / 0.55);
    assert.doesNotMatch(full, /<title>/);
    const marker = full.match(/<line x1="([^"]+)" x2="\1" y1="0" y2="230"[^>]+stroke-dasharray=/);
    assert.ok(marker);
    close(Number(marker[1]) / 1000, (calculateVisibleCagr(history) * 100 - distribution.domainMin) / (distribution.domainMax - distribution.domainMin));
    globalThis.__growthSettings["chart.growthDistribution.syncZoom"] = true;
    globalThis.__growthSettings["chart.growthDistribution.showBuckets"] = false;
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
    assert.doesNotMatch(outside, /stroke-dasharray=/);
    const wideHistory = [point("2020-01-01", 100), point("2020-01-02", 1), point("2022-01-01", 50), point("2022-01-02", 100000)];
    const wide = renderToStaticMarkup(React.createElement(GrowthDistributionChart, {
      history: wideHistory, visibleHistory: wideHistory, asTotalReturn: false,
    }));
    const wideLabels = [...wide.matchAll(/translate-x-1\/2 whitespace-nowrap"[^>]+>(-?[\d,.]+)%</g)].map((match) => Number(match[1].replaceAll(/[,.](?=\d{3})/g, "")));
    assert.ok(wideLabels.length > 1000);
    assert.ok(wideLabels.every((value, index) => index === 0 || value - wideLabels[index - 1] === 5));
  } finally {
    delete globalThis.__growthSettings;
  }
});

test("the diagram draws the outermost bucket bars at full width", async () => {
  const require = createRequire(import.meta.url);
  const mockSettings = `data:text/javascript;base64,${Buffer.from(`
    export const useDeviceProfile = () => "desktop";
    export const useDisplaySetting = (_profile, key) => [{
      "chart.growthDistribution.windowMonths": 12,
      "chart.growthDistribution.bandwidthTenths": 50,
      "chart.growthDistribution.showBuckets": true,
      "chart.growthDistribution.syncZoom": false,
    }[key], () => {}];
  `).toString("base64")}`;
  const component = await compile("../src/components/security/charts/GrowthDistributionChart.tsx", {
    react: pathToFileURL(require.resolve("react")).href,
    "react/jsx-runtime": pathToFileURL(require.resolve("react/jsx-runtime")).href,
    "lucide-react": pathToFileURL(require.resolve("lucide-react")).href,
    "@/hooks/useDisplaySetting": mockSettings,
    "@/lib/axisTicks": await compile("../src/lib/axisTicks.ts"),
    "@/lib/chart/cagr": cagr,
    "@/lib/chart/growthDistribution": distributionModule,
    "./GrowthCumulativeReadout": readoutModule,
  });
  const { GrowthDistributionChart } = await import(component);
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
