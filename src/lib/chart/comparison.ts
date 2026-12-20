import type { DailyPrice } from "@/models/Security";
import { calculateVisibleCagr } from "./cagr";

export interface ChartComparisonSelection {
  first: string;
  second: string | null;
  locked: boolean;
}

export type ChartComparisonAction =
  | { type: "start"; first: string }
  | { type: "move"; second: string | null }
  | { type: "lock" }
  | { type: "end" }
  | { type: "clear" };

export function reduceChartComparison(
  selection: ChartComparisonSelection | null,
  action: ChartComparisonAction,
): ChartComparisonSelection | null {
  switch (action.type) {
    case "start":
      return selection?.locked ? selection : { first: action.first, second: null, locked: false };
    case "move":
      return !selection || selection.locked || selection.second === action.second
        ? selection
        : { ...selection, second: action.second };
    case "lock":
      return selection && selection.second && selection.first !== selection.second
        ? { ...selection, locked: true }
        : selection;
    case "end":
      return selection?.locked ? selection : null;
    case "clear":
      return null;
  }
}

export function calculateChartComparison(first: DailyPrice, second: DailyPrice) {
  const firstTime = Date.parse(`${first.date.slice(0, 10)}T00:00:00Z`);
  const secondTime = Date.parse(`${second.date.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(firstTime) || !Number.isFinite(secondTime) || firstTime === secondTime)
    return null;

  const [start, end] = firstTime < secondTime ? [first, second] : [second, first];
  const difference = end.average - start.average;
  const relative = start.average > 0 && end.average >= 0
    ? end.average / start.average - 1
    : null;
  return {
    cagr: calculateVisibleCagr([start, end]),
    absoluteGain: Number.isFinite(difference) ? difference : null,
    relativeGain: relative !== null && Number.isFinite(relative) ? relative : null,
  };
}

export function comparisonLineGeometry(
  first: { x: number; y: number },
  second: { x: number; y: number },
) {
  const [start, end] = first.x <= second.x ? [first, second] : [second, first];
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  return {
    x: (start.x + end.x) / 2,
    y: (start.y + end.y) / 2,
    length: Math.hypot(dx, dy),
    angle: Math.atan2(dy, dx) * 180 / Math.PI,
  };
}
