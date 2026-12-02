import type { DailyPrice } from "@/models/Security";

const DAYS_PER_YEAR = 365.25;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

export function calculateVisibleCagr(history: DailyPrice[]): number | null {
  if (history.length < 2) return null;

  const first = history[0];
  const last = history[history.length - 1];
  const start = Date.parse(`${first.date.slice(0, 10)}T00:00:00Z`);
  const end = Date.parse(`${last.date.slice(0, 10)}T00:00:00Z`);
  const days = (end - start) / MILLISECONDS_PER_DAY;

  if (
    !Number.isFinite(days) || days <= 0 ||
    !Number.isFinite(first.average) || first.average <= 0 ||
    !Number.isFinite(last.average) || last.average < 0
  ) return null;

  if (last.average === 0) return -1;
  const cagr = Math.expm1(
    (Math.log(last.average) - Math.log(first.average)) * DAYS_PER_YEAR / days,
  );
  return Number.isFinite(cagr) ? cagr : null;
}
