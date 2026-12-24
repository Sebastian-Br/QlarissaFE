import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/notificationOrbit.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { layoutNotificationOrbit, MAX_ORBIT_DOTS } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`
);

test("no notifications produce no dots and no label", () => {
  for (const count of [0, -3, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.deepEqual(layoutNotificationOrbit(count, 10), { dots: [], isOverflowing: false, countLabel: "" });
  }
});

test("one dot sits at 12 o'clock", () => {
  assert.deepEqual(layoutNotificationOrbit(1, 10).dots, [{ x: 0, y: -10, angleDegrees: 0 }]);
});

test("dots are evenly spaced clockwise by 360/N degrees", () => {
  const { dots, countLabel, isOverflowing } = layoutNotificationOrbit(4, 10);
  assert.deepEqual(dots, [
    { x: 0, y: -10, angleDegrees: 0 },
    { x: 10, y: 0, angleDegrees: 90 },
    { x: 0, y: 10, angleDegrees: 180 },
    { x: -10, y: 0, angleDegrees: 270 },
  ]);
  assert.equal(countLabel, "4");
  assert.equal(isOverflowing, false);

  const three = layoutNotificationOrbit(3, 10).dots;
  assert.deepEqual(three.map((dot) => dot.angleDegrees), [0, 120, 240]);
  for (const dot of three) assert.ok(Math.abs(Math.hypot(dot.x, dot.y) - 10) < 0.01);
});

test("more than eight notifications show eight dots and an 8+ label", () => {
  const exactlyEight = layoutNotificationOrbit(8, 10);
  assert.equal(exactlyEight.dots.length, MAX_ORBIT_DOTS);
  assert.equal(exactlyEight.countLabel, "8");
  assert.equal(exactlyEight.isOverflowing, false);

  const many = layoutNotificationOrbit(23, 10);
  assert.equal(many.dots.length, MAX_ORBIT_DOTS);
  assert.deepEqual(many.dots.map((dot) => dot.angleDegrees), [0, 45, 90, 135, 180, 225, 270, 315]);
  assert.equal(many.countLabel, "8+");
  assert.equal(many.isOverflowing, true);
});

test("fractional counts are rounded down", () => {
  assert.equal(layoutNotificationOrbit(2.9, 10).dots.length, 2);
});
