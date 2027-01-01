import { calculateVisibleCagr } from "./cagr";
import type { DailyPrice } from "@/models/Security";

export const BUCKET_WIDTH = 5;
const DENSITY_SAMPLES = 240;
const NORMAL_FACTOR = Math.sqrt(2 * Math.PI);

export interface DistributionBucket {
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

/** History must be sorted by date. Each window ends on the first point on or after its anniversary. */
function forEachWindow(
  history: DailyPrice[],
  months: number,
  visit: (points: DailyPrice[], start: number, end: number) => void,
) {
  if (!Number.isSafeInteger(months) || months < 1) throw new RangeError("Window must be a positive number of months.");
  const dated = history.map((point) => ({
    point,
    timestamp: Date.parse(`${point.date.slice(0, 10)}T00:00:00Z`),
  })).filter(({ timestamp }) => Number.isFinite(timestamp));
  const points = dated.map(({ point }) => point);
  let end = 0;
  for (let start = 0; start < dated.length; start++) {
    const target = calendarAnniversary(dated[start].timestamp, months);
    end = Math.max(end, start + 1);
    while (end < dated.length && dated[end].timestamp < target) end++;
    if (end === dated.length) break;
    visit(points, start, end);
  }
}

export function calculateSlidingGrowth(history: DailyPrice[], months: number): number[] {
  const growth: number[] = [];
  forEachWindow(history, months, (points, start, end) => {
    const cagr = calculateVisibleCagr([points[start], points[end]]);
    if (cagr !== null && Number.isFinite(cagr * 100)) growth.push(cagr * 100);
  });
  return growth;
}

/** The largest fall from a running peak within each window, in percent of that peak (0 or negative). */
export function calculateSlidingDrawdowns(history: DailyPrice[], months: number): number[] {
  const drawdowns: number[] = [];
  forEachWindow(history, months, (points, start, end) => {
    // Skip the windows without a growth figure, so both distributions count the same windows.
    if (calculateVisibleCagr([points[start], points[end]]) === null) return;
    let peak = 0;
    let drawdown = 0;
    for (let index = start; index <= end; index++) {
      const value = points[index].average;
      if (!Number.isFinite(value) || value < 0) continue;
      if (value > peak) peak = value;
      else drawdown = Math.min(drawdown, (value / peak - 1) * 100);
    }
    drawdowns.push(drawdown);
  });
  return drawdowns;
}

/** Every bucket across the occupied range, holding the observations up to its upper boundary. */
export function cumulativeBuckets(buckets: DistributionBucket[]): DistributionBucket[] {
  if (buckets.length === 0) return [];
  const total = buckets.reduce((sum, bucket) => sum + bucket.count, 0);
  const counts = new Map(buckets.map((bucket) => [bucket.lower, bucket.count]));
  const result: DistributionBucket[] = [];
  let count = 0;
  for (let lower = buckets[0].lower; lower <= buckets[buckets.length - 1].lower; lower += BUCKET_WIDTH) {
    count += counts.get(lower) ?? 0;
    result.push({ lower, upper: lower + BUCKET_WIDTH, count, likelihood: count / total });
  }
  return result;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Abramowitz and Stegun 7.1.26; the absolute error is below 1.5e-7. */
function erf(value: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(value));
  const polynomial = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  return Math.sign(value) * (1 - polynomial * Math.exp(-value * value));
}

/**
 * Mirrors the kernels near an upper bound, so that no density leaks into impossible values. Kernels
 * eight or more bandwidths away do not measurably reach the bound.
 */
function kernelCenters(values: number[], bandwidth: number, upperBound: number): number[] {
  const mirrored = values
    .filter((value) => upperBound - value < 8 * bandwidth)
    .map((value) => 2 * upperBound - value);
  return values.concat(mirrored);
}

/**
 * Probability of at most `position` under the Gaussian KDE, including its tails beyond the plotted
 * domain. Values must not be empty and the bandwidth must be positive.
 */
export function kdeCumulativeLikelihood(
  values: number[],
  bandwidth: number,
  position: number,
  upperBound = Infinity,
): number {
  if (position >= upperBound) return 1;
  const centers = kernelCenters(values, bandwidth, upperBound);
  let sum = 0;
  for (const center of centers) sum += erf((position - center) / (bandwidth * Math.SQRT2));
  return Math.min(1, Math.max(0, (sum + centers.length) / (2 * values.length)));
}

/**
 * Shares of the observations strictly below and strictly above `position`, counted without any
 * smoothing. The values must be in ascending order and not empty.
 */
export function observedShares(sorted: number[], position: number): { below: number; above: number } {
  const countBefore = (isBefore: (value: number) => boolean) => {
    let low = 0;
    let high = sorted.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (isBefore(sorted[middle])) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  return {
    below: countBefore((value) => value < position) / sorted.length,
    above: (sorted.length - countBefore((value) => value <= position)) / sorted.length,
  };
}

/**
 * Values, bucket boundaries, and bandwidth are expressed in percentage points. No value may exceed
 * the upper bound; the bucket ending at the bound includes it.
 */
export function createDistribution(values: number[], bandwidth: number, upperBound = Infinity) {
  if (!Number.isFinite(bandwidth) || bandwidth <= 0) throw new RangeError("Bandwidth must be positive.");
  if (values.some((value) => !Number.isFinite(value))) throw new RangeError("Values must be finite.");
  if (values.length === 0) return null;

  const counts = new Map<number, number>();
  const highestIndex = Math.ceil(upperBound / BUCKET_WIDTH) - 1;
  for (const value of values) {
    const index = Math.min(Math.floor(value / BUCKET_WIDTH), highestIndex);
    counts.set(index, (counts.get(index) ?? 0) + 1);
  }
  const buckets: DistributionBucket[] = [...counts.entries()]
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
  const centers = kernelCenters(values, bandwidth, upperBound);
  const density = [...positions].sort((a, b) => a - b).map((x) => {
    let sum = 0;
    for (const center of centers) {
      const z = (x - center) / bandwidth;
      sum += Math.exp(-0.5 * z * z);
    }
    return { x, y: sum / (values.length * bandwidth * NORMAL_FACTOR) };
  });
  return { buckets, density, domainMin, domainMax, sorted };
}
