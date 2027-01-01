import assert from "node:assert/strict";
import test from "node:test";
import { tracePaths } from "../src/lib/liveTrace.ts";

const laneOf = (path) => Number(/L \S+ (\S+) H/.exec(path)[1]);

test("the trace reaching farther sideways turns higher, on either side of the source", () => {
  for (const direction of [-1, 1]) {
    const source = { x: 500, y: 0 };
    const [near, far] = tracePaths(source, [{ x: 500 + direction * 60, y: 90 }, { x: 500 + direction * 300, y: 90 }]);

    assert.ok(laneOf(far) < laneOf(near));
  }
});

test("each trace runs from its own pin to its target, also when the target is straight below", () => {
  const [left, right] = tracePaths({ x: 100, y: 10 }, [{ x: 95, y: 100 }, { x: 105, y: 100 }]);

  assert.match(left, /^M 95 10 .* L 95 \S+ V 100$/);
  assert.match(right, /^M 105 10 .* L 105 \S+ V 100$/);
});
