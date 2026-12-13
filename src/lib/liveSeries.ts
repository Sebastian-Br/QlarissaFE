import {
  dateOnlyFromTimestamp,
  mergeLivePriceIntoHistory,
  type LivePrice,
} from "@/lib/livePrices";
import {
  mergeLivePriceIntoTotalReturns,
  type ChartPricePoint,
  type SeriesMode,
} from "@/lib/totalReturn";

export function mergeLiveUpdate(
  history: ChartPricePoint[],
  mode: SeriesMode,
  update: LivePrice,
  date = dateOnlyFromTimestamp(update.timestamp),
): ChartPricePoint[] {
  if (!date) return history;
  return mode.kind === "totalReturn"
    ? mergeLivePriceIntoTotalReturns(history, mode.anchor, update, date)
    : mergeLivePriceIntoHistory(history, update, date);
}
