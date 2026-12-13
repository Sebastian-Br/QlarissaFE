import type { DailyPrice, TotalReturnPoint } from "@/models/Security";
import type { LivePrice } from "@/lib/livePrices";

export const DEFAULT_TOTAL_RETURN_BASE_VALUE = 100;

export type ChartPricePoint = DailyPrice & { underlyingPrice?: number };

export type SeriesMode =
  | { kind: "price" }
  | { kind: "totalReturn"; anchor: TotalReturnPoint | null };

export function isValidTotalReturnBaseValue(value: number) {
  return Number.isFinite(value) && value > 0;
}

/** Total-return points carry no OHLC data; price fields hold the plotted value. */
function toChartPoint(point: TotalReturnPoint): ChartPricePoint {
  return {
    date: point.date,
    open: point.value,
    close: point.value,
    high: point.value,
    low: point.value,
    average: point.value,
    underlyingPrice: point.average,
  };
}

export function totalReturnsToChartHistory(
  points: TotalReturnPoint[] | null | undefined,
): ChartPricePoint[] {
  return (points ?? []).map(toChartPoint);
}

export function latestTotalReturnPoint(
  points: TotalReturnPoint[] | null | undefined,
): TotalReturnPoint | null {
  let latest: TotalReturnPoint | null = null;
  for (const point of points ?? [])
    if (!latest || point.date > latest.date) latest = point;
  return latest;
}

/**
 * Live total-return value = anchor value * live price / anchor average. The anchor is the latest
 * historical point and is never replaced by a provisional point.
 */
export function mergeLivePriceIntoTotalReturns(
  history: ChartPricePoint[],
  anchor: TotalReturnPoint | null,
  update: LivePrice,
  date: string,
): ChartPricePoint[] {
  if (
    !anchor ||
    date <= anchor.date ||
    !Number.isFinite(update.price) ||
    !Number.isFinite(anchor.average) ||
    anchor.average <= 0
  )
    return history;

  if (history.some((point) => point.date >= date)) return history;

  const point = toChartPoint({
    date,
    value: (anchor.value * update.price) / anchor.average,
    average: update.price,
  });
  return [...history, point];
}

/** Defaults only an omitted (legacy) base; an explicitly invalid base is kept so it can be surfaced. */
export function withDefaultTotalReturnBase<T extends { totalReturnBaseValue?: number | null }>(settings: T): T {
  return settings.totalReturnBaseValue === undefined || settings.totalReturnBaseValue === null
    ? { ...settings, totalReturnBaseValue: DEFAULT_TOTAL_RETURN_BASE_VALUE }
    : settings;
}
