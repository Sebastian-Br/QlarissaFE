import { calculateVisibleCagr } from "./cagr";
import type { DailyPrice } from "@/models/Security";

export const BUCKET_WIDTH = 5;
const DENSITY_SAMPLES = 240;
const NORMAL_FACTOR = Math.sqrt(2 * Math.PI);

export interface GrowthBucket {
  lower: number;
  upper: number;
  count: number;
  likelihood: number;
}

function calendarAnniversary(timestamp: number, months: number): number {
  const date = new Date(timestamp);
  const day = date.getUTCDate();
  const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, lastDay));
  return first.getTime();
}

/** History must be sorted by date. Each start uses the first point on or after its anniversary. */
export function calculateSlidingGrowth(history: DailyPrice[], months: number): number[] {
  if (!Number.isSafeInteger(months) || months < 1) throw new RangeError("Window must be a positive number of months.");
  const points = history.map((point) => ({
    point,
    timestamp: Date.parse(`${point.date.slice(0, 10)}T00:00:00Z`),
  })).filter(({ timestamp }) => Number.isFinite(timestamp));
  const growth: number[] = [];
  let end = 0;
  for (let start = 0; start < points.length; start++) {
    const target = calendarAnniversary(points[start].timestamp, months);
    end = Math.max(end, start + 1);
    while (end < points.length && points[end].timestamp < target) end++;
    if (end === points.length) break;
    const cagr = calculateVisibleCagr([points[start].point, points[end].point]);
    if (cagr !== null && Number.isFinite(cagr * 100)) growth.push(cagr * 100);
  }
  return growth;
}

/** Abramowitz and Stegun 7.1.26; the absolute error is below 1.5e-7. */
function erf(value: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(value));
  const polynomial = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  return Math.sign(value) * (1 - polynomial * Math.exp(-value * value));
}

/**
 * Probability that growth is at most `position` under the Gaussian KDE, including its tails beyond
 * the plotted domain. Values must not be empty and the bandwidth must be positive.
 */
export function kdeCumulativeLikelihood(values: number[], bandwidth: number, position: number): number {
  let sum = 0;
  for (const value of values) sum += erf((position - value) / (bandwidth * Math.SQRT2));
  return Math.min(1, Math.max(0, 0.5 + sum / (2 * values.length)));
}

/** Values, bucket boundaries, and bandwidth are expressed in percentage points. */
export function createGrowthDistribution(values: number[], bandwidth: number) {
  if (!Number.isFinite(bandwidth) || bandwidth <= 0) throw new RangeError("Bandwidth must be positive.");
  if (values.some((value) => !Number.isFinite(value))) throw new RangeError("Growth values must be finite.");
  if (values.length === 0) return null;

  const counts = new Map<number, number>();
  for (const value of values) {
    const index = Math.floor(value / BUCKET_WIDTH);
    counts.set(index, (counts.get(index) ?? 0) + 1);
  }
  const buckets: GrowthBucket[] = [...counts.entries()]
    .sort(([a], [b]) => a - b)
    .map(([index, count]) => ({
      lower: index * BUCKET_WIDTH,
      upper: (index + 1) * BUCKET_WIDTH,
      count,
      likelihood: count / values.length,
    }));
  // The axis spans the occupied buckets so that the outermost bars are never cut off.
  const domainMin = buckets[0].lower;
  const domainMax = buckets[buckets.length - 1].upper;
  const sorted = [...values].sort((a, b) => a - b);
  const positions = new Set(
    Array.from({ length: DENSITY_SAMPLES + 1 }, (_, index) =>
      domainMin + (domainMax - domainMin) * index / DENSITY_SAMPLES,
    ),
  );
  for (let index = 0; index <= 100; index++) {
    const value = sorted[Math.round(index * (sorted.length - 1) / 100)];
    for (const offset of [-2, 0, 2]) {
      const position = value + offset * bandwidth;
      if (position >= domainMin && position <= domainMax) positions.add(position);
    }
  }
  const density = [...positions].sort((a, b) => a - b).map((x) => {
    let sum = 0;
    for (const value of values) {
      const z = (x - value) / bandwidth;
      sum += Math.exp(-0.5 * z * z);
    }
    return { x, y: sum / (values.length * bandwidth * NORMAL_FACTOR) };
  });
  return { buckets, density, domainMin, domainMax };
}
