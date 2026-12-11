import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const sourcePath = fileURLToPath(new URL("../src/lib/dashboardLayout.ts", import.meta.url));
const source = await readFile(sourcePath, "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
});
const layout = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);

const card = { width: 80, height: 288 };
const holdings = { x: 400, y: 0, width: 600, height: 620 };

test("layout documents round-trip and reject malformed entries", () => {
  const positions = new Map([[12, { x: 10.4, y: 20.6 }], [3, { x: 0, y: 0 }]]);
  const raw = layout.serializeDashboardLayout(positions);
  assert.equal(raw, '{"version":1,"watchlists":{"3":[0,0],"12":[10,21]}}');
  assert.deepEqual([...layout.parseDashboardLayout(raw)], [[3, { x: 0, y: 0 }], [12, { x: 10, y: 21 }]]);

  const parsed = layout.parseDashboardLayout(
    '{"version":1,"watchlists":{"1":[1,2],"x":[1,1],"-2":[1,1],"4":[-1,0],"5":[1],"6":["1",2],"007":[1,1]}}',
  );
  assert.deepEqual([...parsed.keys()], [1]);
  assert.equal(layout.parseDashboardLayout("not json").size, 0);
  assert.equal(layout.parseDashboardLayout('{"version":2,"watchlists":{"1":[1,2]}}').size, 0);
  assert.deepEqual(
    [...layout.pruneDashboardLayout(positions, [12, 99]).keys()],
    [12],
  );
});

test("placements enforce left, right and top borders but leave the bottom open", () => {
  assert.deepEqual(layout.clampToCanvas({ x: -5, y: -5 }, card, 1000), { x: 0, y: 0 });
  assert.deepEqual(layout.clampToCanvas({ x: 990, y: 5000 }, card, 1000), { x: 920, y: 5000 });
  assert.equal(layout.isFreePlacement({ x: 921, y: 0 }, card, [], 1000), false);
  assert.equal(layout.isFreePlacement({ x: 0, y: 4000 }, card, [], 1000), true);
});

test("touching elements do not overlap, intersecting ones do", () => {
  assert.equal(layout.rectsOverlap({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 0, width: 10, height: 10 }), false);
  assert.equal(layout.rectsOverlap({ x: 0, y: 0, width: 11, height: 10 }, { x: 10, y: 5, width: 10, height: 10 }), true);
});

test("dragging snaps magnetically to borders and docking guides of other elements", () => {
  const candidates = layout.dockingCandidates(card, [holdings], 1200, 20);
  const nearLeftOfHoldings = layout.snapToCandidates({ x: 296, y: 7 }, candidates, 12);
  assert.deepEqual(nearLeftOfHoldings.point, { x: 300, y: 0 });
  assert.deepEqual(nearLeftOfHoldings.guides, { x: 380, y: 0 });

  const nearRightBorder = layout.snapToCandidates({ x: 1112, y: 640 }, candidates, 12);
  assert.deepEqual(nearRightBorder.point, { x: 1120, y: 640 });
  assert.deepEqual(nearRightBorder.guides, { x: 1200, y: 640 });

  const free = layout.snapToCandidates({ x: 200, y: 300 }, candidates, 12);
  assert.deepEqual(free.point, { x: 200, y: 300 });
  assert.deepEqual(free.guides, { x: null, y: null });
});

test("blocked drops resolve to the nearest free docking position", () => {
  const point = layout.findNearestFreePosition({ x: 420, y: 100 }, card, [holdings], 1200, 20);
  assert.deepEqual(point, { x: 300, y: 100 });
  assert.equal(layout.isFreePlacement(point, card, [holdings], 1200), true);

  const unchanged = layout.findNearestFreePosition({ x: 50, y: 50 }, card, [holdings], 1200, 20);
  assert.deepEqual(unchanged, { x: 50, y: 50 });
});

test("unplaced elements fill the first free spot row-wise from the top left", () => {
  const placed = [holdings];
  const first = layout.autoPlace(card, placed, 1100, 20);
  assert.deepEqual(first, { x: 0, y: 0 });
  placed.push({ ...first, ...card });
  const second = layout.autoPlace(card, placed, 1100, 20);
  assert.deepEqual(second, { x: 100, y: 0 });
  placed.push({ ...second, ...card });
  // Next to holdings there is no horizontal room (1000 + 20 + 80 = 1100 fits exactly).
  assert.deepEqual(layout.autoPlace(card, placed, 1100, 20), { x: 200, y: 0 });
  assert.deepEqual(layout.autoPlace(card, [{ x: 0, y: 0, width: 1100, height: 100 }], 1100, 20), { x: 0, y: 120 });
});

test("display resolution clamps saved positions, pushes overlaps down and auto-places new items", () => {
  const items = [1, 2, 3].map((id) => ({ id, size: card }));
  const saved = new Map([
    [1, { x: 2000, y: 0 }],
    [2, { x: 900, y: 100 }],
  ]);
  const resolved = layout.resolveDashboardLayout(items, saved, [holdings], 1000, 20);
  assert.deepEqual(resolved.get(1), { x: 920, y: 640 });
  assert.deepEqual(resolved.get(2), { x: 900, y: 948 });
  assert.deepEqual(resolved.get(3), { x: 0, y: 0 });
  assert.deepEqual(saved.get(1), { x: 2000, y: 0 });

  const rects = [...resolved].map(([id, point]) => ({ id, ...point, ...card }));
  for (const rect of rects) {
    assert.equal(layout.rectsOverlap(rect, holdings), false);
    for (const other of rects) {
      if (other.id !== rect.id) assert.equal(layout.rectsOverlap(rect, other), false);
    }
  }
});

test("keyboard nudges skip over blocked positions and stop at borders", () => {
  assert.deepEqual(layout.nudgePosition({ x: 320, y: 0 }, { x: 8, y: 0 }, card, [holdings], 1200), { x: 1000, y: 0 });
  assert.deepEqual(layout.nudgePosition({ x: 0, y: 0 }, { x: -8, y: 0 }, card, [], 1200), { x: 0, y: 0 });
  assert.deepEqual(layout.nudgePosition({ x: 1118, y: 0 }, { x: 8, y: 0 }, card, [], 1200), { x: 1120, y: 0 });
});

test("expansion opens leftward near the right border", () => {
  assert.equal(layout.expansionDirection({ x: 0, y: 0 }, 80, 480, 1200), "right");
  assert.equal(layout.expansionDirection({ x: 1100, y: 0 }, 80, 480, 1200), "left");
  assert.equal(layout.expansionDirection({ x: 0, y: 0 }, 80, 480, 300), "right");
});
