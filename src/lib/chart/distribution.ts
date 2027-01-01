import { calculateVisibleCagr } from "./cagr";
import type { DailyPrice } from "@/models/Security";

export const BUCKET_WIDTH = 5;
const DENSITY_SAMPLES = 240;
const NORMAL_FACTOR = Math.sqrt(2 * Math.PI);
const BINS_PER_BANDWIDTH = 20;
/** Gaussian kernels are cut off beyond this many bandwidths, where less than 2e-8 remains. */
const KERNEL_REACH = 6;

export interface DistributionBucket {
  lower: number;
  upper: number;
  count: number;
  likelihood: number;
}

export interface SlidingWindow {
  startDate: string;
  endDate: string;
  value: number;
}

/** Number of leading items for which the predicate holds; it must not hold again after failing once. */
function leadingCount<T>(items: T[], holds: (item: T) => boolean): number {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (holds(items[middle])) low = middle + 1;
    else high = middle;
  }
  return low;
}

function calendarAnniversary(timestamp: number, months: number): number {
  const date = new Date(timestamp);
  const day = date.getUTCDate();
  const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, lastDay));
  return first.getTime();
}

/**
 * One window per start date, in date order. History must be sorted by date, and each window ends on
 * the first point on or after its anniversary. Windows without a value are left out.
 */
function slidingWindows(
  history: DailyPrice[],
  months: number,
  measure: (points: DailyPrice[], start: number, end: number) => number | null,
): SlidingWindow[] {
  if (!Number.isSafeInteger(months) || months < 1) throw new RangeError("Window must be a positive number of months.");
  const dated = history.map((point) => ({
    point,
    timestamp: Date.parse(`${point.date.slice(0, 10)}T00:00:00Z`),
  })).filter(({ timestamp }) => Number.isFinite(timestamp));
  const points = dated.map(({ point }) => point);
  const windows: SlidingWindow[] = [];
  let end = 0;
  for (let start = 0; start < dated.length; start++) {
    const target = calendarAnniversary(dated[start].timestamp, months);
    end = Math.max(end, start + 1);
    while (end < dated.length && dated[end].timestamp < target) end++;
    if (end === dated.length) break;
    const value = measure(points, start, end);
    if (value !== null) {
      windows.push({ startDate: points[start].date.slice(0, 10), endDate: points[end].date.slice(0, 10), value });
    }
  }
  return windows;
}

export function calculateSlidingGrowth(history: DailyPrice[], months: number): SlidingWindow[] {
  return slidingWindows(history, months, (points, start, end) => {
    const cagr = calculateVisibleCagr([points[start], points[end]]);
    return cagr !== null && Number.isFinite(cagr * 100) ? cagr * 100 : null;
  });
}

/** The largest fall from a running peak within each window, in percent of that peak (0 or negative). */
export function calculateSlidingDrawdowns(history: DailyPrice[], months: number): SlidingWindow[] {
  return slidingWindows(history, months, (points, start, end) => {
    // Skip the windows without a growth figure, so both distributions count the same windows.
    if (calculateVisibleCagr([points[start], points[end]]) === null) return null;
    let peak = 0;
    let drawdown = 0;
    for (let index = start; index <= end; index++) {
      const value = points[index].average;
      if (!Number.isFinite(value) || value < 0) continue;
      if (value > peak) peak = value;
      else drawdown = Math.min(drawdown, (value / peak - 1) * 100);
    }
    return drawdown;
  });
}

/**
 * Values of the windows lying entirely between two dates. They equal the windows of the history cut
 * to those dates, without recalculating them.
 */
export function windowValuesBetween(windows: SlidingWindow[], firstDate: string, lastDate: string): number[] {
  const first = firstDate.slice(0, 10);
  const last = lastDate.slice(0, 10);
  return windows
    .slice(
      leadingCount(windows, (window) => window.startDate < first),
      leadingCount(windows, (window) => window.endDate <= last),
    )
    .map((window) => window.value);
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
 * Gaussian KDE over observations grouped into bins of a twentieth of the bandwidth, so that an
 * evaluation only visits the bins within reach instead of every observation. No value may exceed the
 * upper bound: kernels near it are mirrored, so that no density leaks into impossible values.
 */
export function createKde(values: number[], bandwidth: number, upperBound = Infinity) {
  const reach = KERNEL_REACH * bandwidth;
  const bins = new Map<number, { count: number; sum: number }>();
  const add = (value: number) => {
    const key = Math.round(value / bandwidth * BINS_PER_BANDWIDTH);
    const bin = bins.get(key);
    if (bin) {
      bin.count++;
      bin.sum += value;
    } else bins.set(key, { count: 1, sum: value });
  };
  for (const value of values) {
    add(value);
    if (upperBound - value < reach) add(2 * upperBound - value);
  }
  const kernels = [...bins.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, { count, sum }]) => ({ center: sum / count, count }));
  const countBefore = [0];
  for (const { count } of kernels) countBefore.push(countBefore[countBefore.length - 1] + count);

  /** Adds up the kernels within reach; `first` is the index of the lowest of them. */
  const sumNear = (position: number, shape: (z: number) => number) => {
    const first = leadingCount(kernels, (kernel) => kernel.center < position - reach);
    let sum = 0;
    for (let index = first; index < kernels.length && kernels[index].center <= position + reach; index++) {
      sum += kernels[index].count * shape((position - kernels[index].center) / bandwidth);
    }
    return { first, sum };
  };

  return {
    density(position: number): number {
      return sumNear(position, (z) => Math.exp(-0.5 * z * z)).sum / (values.length * bandwidth * NORMAL_FACTOR);
    },
    /** Probability of at most `position`, including the tails beyond the plotted domain. */
    cumulative(position: number): number {
      if (position >= upperBound) return 1;
      const { first, sum } = sumNear(position, (z) => 0.5 * (1 + erf(z / Math.SQRT2)));
      return Math.min(1, Math.max(0, (countBefore[first] + sum) / values.length));
    },
  };
}

/**
 * Shares of the observations strictly below and strictly above `position`, counted without any
 * smoothing. The values must be in ascending order and not empty.
 */
export function observedShares(sorted: number[], position: number): { below: number; above: number } {
  return {
    below: leadingCount(sorted, (value) => value < position) / sorted.length,
    above: (sorted.length - leadingCount(sorted, (value) => value <= position)) / sorted.length,
  };
}

/**
 * Values, bucket boundaries, and bandwidth are expressed in percentage points. No value may exceed
 * the upper bound; the bucket ending at the bound includes it. The curve is the KDE density, or its
 * cumulative likelihood.
 */
export function createDistribution(values: number[], bandwidth: number, upperBound = Infinity, cumulative = false) {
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
  const kde = createKde(values, bandwidth, upperBound);
  const curve = [...positions].sort((a, b) => a - b).map((x) => ({
    x,
    y: cumulative ? kde.cumulative(x) : kde.density(x),
  }));
  return { buckets, curve, domainMin, domainMax, sorted };
}
