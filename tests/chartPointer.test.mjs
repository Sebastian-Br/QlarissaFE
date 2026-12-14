import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const source = await readFile(new URL("../src/hooks/useChartPointer.ts", import.meta.url), "utf8");
const reactUrl = pathToFileURL(createRequire(import.meta.url).resolve("react")).href;
const output = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText.replace('from "react"', `from "${reactUrl}"`);
const { useChartPointer } = await import(
  `data:text/javascript;base64,${Buffer.from(output).toString("base64")}`
);
const plotSource = await readFile(new URL("../src/lib/chart/plot.ts", import.meta.url), "utf8");
const plotOutput = ts.transpileModule(plotSource, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { PLOT, PRICE_PLOT, isInsidePlot, clientToPlotY, findHoveredPlotIndex } = await import(
  `data:text/javascript;base64,${Buffer.from(plotOutput).toString("base64")}`
);

function Chart({ pointerPosition, value }) {
  const { hovered } = useChartPointer({
    viewport: {
      pointerPosition,
      setPointerPosition() {},
      setPan() {},
      pan: 0,
      pointCount: 2,
      maxPan: 0,
    },
    axisWidth: 100,
    getHover: (x, y, bounds) => `${value}:${x - bounds.left},${y - bounds.top}`,
  });
  return React.createElement("span", null, hovered ?? "none");
}

test("hover follows current chart data and pointer geometry without an effect update", () => {
  const pointerPosition = { x: 30, y: 40, bounds: { left: 10, top: 20 } };
  const render = (value, pointer = pointerPosition) =>
    renderToStaticMarkup(React.createElement(Chart, { value, pointerPosition: pointer }));

  assert.equal(render("old"), "<span>old:20,20</span>");
  assert.equal(render("live"), "<span>live:20,20</span>");
  assert.equal(render("zoomed", { ...pointerPosition, bounds: { left: 5, top: 10 } }), "<span>zoomed:25,30</span>");
  assert.equal(render("hidden", null), "<span>none</span>");
});

test("price chart hover follows the inset plot while other charts retain their bounds", () => {
  const box = { left: 0, top: 0, width: 1026, height: 526 };
  const x = 513;
  const abovePricePlot = 13 + 500 * ((PLOT.top + PRICE_PLOT.top) / 200);
  const topOfPricePlot = 13 + 500 * (PRICE_PLOT.top / 100);
  assert.equal(isInsidePlot(box, x, abovePricePlot), true);
  assert.equal(isInsidePlot(box, x, abovePricePlot, PRICE_PLOT), false);
  assert.equal(isInsidePlot(box, x, topOfPricePlot, PRICE_PLOT), true);
  assert.equal(clientToPlotY(box, abovePricePlot, PRICE_PLOT), PRICE_PLOT.top);
  const points = [{ x: 50, y: PRICE_PLOT.top }, { x: 60, y: PRICE_PLOT.top }];
  assert.equal(findHoveredPlotIndex(points, 50, PRICE_PLOT.top, 2, false, 1, 1, PRICE_PLOT), 0);
  assert.equal(findHoveredPlotIndex(points, 50, PLOT.top, 2, true, 1, 1, PRICE_PLOT), -1);
});
