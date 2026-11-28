import {
  dateOnlyFromTimestamp,
  mergeLivePriceIntoHistory,
  type LivePrice,
} from "@/lib/livePrices";
import {
  mergeLivePriceIntoTotalReturns,
  type SeriesMode,
} from "@/lib/totalReturn";
import type { DailyPrice } from "@/models/Security";

export function mergeLiveUpdate(
  history: DailyPrice[],
  mode: SeriesMode,
  update: LivePrice,
  date = dateOnlyFromTimestamp(update.timestamp),
): DailyPrice[] {
  if (!date) return history;
  return mode.kind === "totalReturn"
    ? mergeLivePriceIntoTotalReturns(history, mode.anchor, update, date)
    : mergeLivePriceIntoHistory(history, update, date);
}
