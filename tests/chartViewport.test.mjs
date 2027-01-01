import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const dataUrl = (code) => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const compile = async (path) => ts.transpileModule(await readFile(new URL(path, import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;

// Just enough of React to run the hook and keep its state between renders.
const react = dataUrl(["useState", "useMemo", "useCallback", "useEffect"]
  .map((name) => `export const ${name} = (...args) => globalThis.__react.${name}(...args);`)
  .join("\n"));
const { useChartViewport } = await import(dataUrl((await compile("../src/hooks/useChartViewport.ts"))
  .replace('from "react"', `from "${react}"`)
  .replace('"@/lib/chart/plot"', `"${dataUrl(await compile("../src/lib/chart/plot.ts"))}"`)));

test("the wheel zooms inside the plot and otherwise scrolls the page", () => {
  const state = [];
  let slot = 0;
  let onWheel;
  globalThis.Element = class {};
  globalThis.__react = {
    useState(initial) {
      const index = slot++;
      if (!(index in state)) state[index] = initial;
      return [state[index], (value) => { state[index] = value; }];
    },
    useMemo: (create) => create(),
    useCallback: (callback) => callback,
    useEffect: (effect) => { effect(); },
  };
  const chartRef = {
    current: {
      addEventListener: (_type, listener) => { onWheel = listener; },
      removeEventListener() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 500 }),
    },
  };
  const items = Array.from({ length: 100 }, (_, index) => index);
  const render = () => {
    slot = 0;
    return useChartViewport({ items, chartRef });
  };
  const wheel = (deltaY, clientX = 500, clientY = 250) => {
    let captured = false;
    onWheel({ deltaY, clientX, clientY, preventDefault: () => { captured = true; }, stopPropagation() {} });
    const { visibleItems } = render();
    return { captured, visible: visibleItems.length };
  };

  try {
    render();
    assert.deepEqual(wheel(100), { captured: false, visible: 100 });
    assert.deepEqual(wheel(-100), { captured: true, visible: 76 });
    // Above the plot, beside it and below it, the wheel neither zooms nor is captured.
    for (const [clientX, clientY] of [[500, 30], [30, 250], [500, 470]]) {
      assert.deepEqual(wheel(-100, clientX, clientY), { captured: false, visible: 76 });
      assert.deepEqual(wheel(100, clientX, clientY), { captured: false, visible: 76 });
    }
    // The step that brings everything back into view still zooms; the next one scrolls.
    assert.deepEqual(wheel(100), { captured: true, visible: 100 });
    assert.deepEqual(wheel(100), { captured: false, visible: 100 });
  } finally {
    delete globalThis.__react;
    delete globalThis.Element;
  }
});
