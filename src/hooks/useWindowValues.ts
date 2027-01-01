import { useMemo } from "react";
import { windowValuesBetween } from "@/lib/chart/distribution";
import type { SlidingWindow } from "@/lib/chart/distribution";
import type { ChartPricePoint } from "@/lib/totalReturn";

/**
 * Values of the rolling windows a distribution chart shows. All windows are calculated once per
 * history and period; with zoom sync, panning and zooming only select those in view.
 */
export function useWindowValues(
  calculate: (history: ChartPricePoint[], months: number) => SlidingWindow[],
  history: ChartPricePoint[],
  visibleHistory: ChartPricePoint[],
  months: number,
  syncZoom: boolean,
): number[] {
  const windows = useMemo(() => calculate(history, months), [calculate, history, months]);
  const source = syncZoom ? visibleHistory : history;
  const firstDate = source[0]?.date ?? "";
  const lastDate = source[source.length - 1]?.date ?? "";
  return useMemo(() => windowValuesBetween(windows, firstDate, lastDate), [windows, firstDate, lastDate]);
}
