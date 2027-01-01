import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const dataUrl = (code) => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const compile = async (path) => ts.transpileModule(await readFile(new URL(path, import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;

// Just enough of React to run the hook and keep its state between renders.
const react = dataUrl(["useState", "useRef", "useMemo", "useCallback", "useEffect"]
  .map((name) => `export const ${name} = (...args) => globalThis.__react.${name}(...args);`)
  .join("\n"));
const { useChartViewport } = await import(dataUrl((await compile("../src/hooks/useChartViewport.ts"))
  .replace('from "react"', `from "${react}"`)
  .replace('"@/lib/chart/plot"', `"${dataUrl(await compile("../src/lib/chart/plot.ts"))}"`)));

test("the wheel zooms inside the plot and refuses one gesture before scrolling the page", () => {
  const state = [];
  let slot = 0;
  let animations = 0;
  const chartListeners = {};
  const pageListeners = {};
  globalThis.Element = class {};
  globalThis.window = {
    addEventListener: (type, listener) => { pageListeners[type] = listener; },
    removeEventListener() {},
    matchMedia: () => ({ matches: false }),
  };
  globalThis.__react = {
    useState(initial) {
      const index = slot++;
      if (!(index in state)) state[index] = initial;
      return [state[index], (value) => { state[index] = value; }];
    },
    useRef(initial) {
      const index = slot++;
      if (!(index in state)) state[index] = { current: initial };
      return state[index];
    },
    useMemo: (create) => create(),
    useCallback: (callback) => callback,
    useEffect: (effect) => { effect(); },
  };
  const chartRef = {
    current: {
      addEventListener: (type, listener) => { chartListeners[type] = listener; },
      removeEventListener() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 500 }),
      animate: () => { animations++; },
    },
  };
  const items = Array.from({ length: 100 }, (_, index) => index);
  const render = () => {
    slot = 0;
    return useChartViewport({ items, chartRef });
  };
  let time = 0;
  /** `pause` is the time since the previous event. */
  const wheel = (deltaY, { pause = 1000, clientX = 500, clientY = 250 } = {}) => {
    let captured = false;
    time += pause;
    chartListeners.wheel({
      deltaY, clientX, clientY, timeStamp: time,
      preventDefault: () => { captured = true; }, stopPropagation() {},
    });
    const { visibleItems } = render();
    return { captured, visible: visibleItems.length, animations };
  };

  try {
    render();
    // Fully zoomed out: the first gesture is refused as a whole, with one animation.
    assert.deepEqual(wheel(100), { captured: true, visible: 100, animations: 1 });
    assert.deepEqual(wheel(100, { pause: 100 }), { captured: true, visible: 100, animations: 1 });
    assert.deepEqual(wheel(100, { pause: 200 }), { captured: true, visible: 100, animations: 1 });
    // The next gesture scrolls the page.
    assert.deepEqual(wheel(100), { captured: false, visible: 100, animations: 1 });
    assert.deepEqual(wheel(100, { pause: 100 }), { captured: false, visible: 100, animations: 1 });
    // Leaving the chart or zooming makes the next attempt the first again.
    chartListeners.pointerleave();
    assert.deepEqual(wheel(100), { captured: true, visible: 100, animations: 2 });
    assert.deepEqual(wheel(-100), { captured: true, visible: 76, animations: 2 });
    assert.deepEqual(wheel(100), { captured: true, visible: 100, animations: 2 });
    assert.deepEqual(wheel(100), { captured: true, visible: 100, animations: 3 });
    // A page scroll passing over the chart is not stopped.
    chartListeners.pointerleave();
    pageListeners.scroll({ timeStamp: (time += 1000) });
    assert.deepEqual(wheel(100, { pause: 100 }), { captured: false, visible: 100, animations: 3 });
    // Above the plot, beside it and below it, the wheel neither zooms nor is captured.
    assert.equal(wheel(-100).visible, 76);
    for (const [clientX, clientY] of [[500, 30], [30, 250], [500, 470]]) {
      assert.deepEqual(wheel(-100, { clientX, clientY }), { captured: false, visible: 76, animations: 3 });
      assert.deepEqual(wheel(100, { clientX, clientY }), { captured: false, visible: 76, animations: 3 });
    }
  } finally {
    delete globalThis.__react;
    delete globalThis.Element;
    delete globalThis.window;
  }
});
