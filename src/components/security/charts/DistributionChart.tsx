import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { Settings2 } from "lucide-react";
import type { useDistributionSettings } from "@/hooks/useDistributionSettings";
import { formatTickValue } from "@/lib/axisTicks";
import {
  BUCKET_WIDTH,
  createDistribution,
  cumulativeBuckets,
  observedShares,
} from "@/lib/chart/distribution";
import type { DistributionBucket } from "@/lib/chart/distribution";
import { CumulativeReadout } from "./CumulativeReadout";

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
// Rounding before formatting avoids "-0%".
const percent = (value: number) => `${number.format(Math.round(value * 100) / 100 || 0)}%`;
const axisFractions = [0, 0.25, 0.5, 0.75, 1];
const plotHeightClass = "h-64 sm:h-72";

function SettingNumber({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const errorId = useId();
  useEffect(() => setDraft(String(value)), [value]);
  const parsed = Number(draft);
  const valid = draft.trim() !== "" && Number.isFinite(parsed) &&
    parsed >= min && parsed <= max &&
    Math.abs(parsed / step - Math.round(parsed / step)) < 1e-8;

  return (
    <label className="grid gap-1.5 text-xs font-medium text-slate-400">
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={draft}
        aria-invalid={!valid}
        aria-describedby={!valid ? errorId : undefined}
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);
          const parsed = Number(next);
          if (next.trim() && Number.isFinite(parsed) && parsed >= min && parsed <= max &&
              Math.abs(parsed / step - Math.round(parsed / step)) < 1e-8)
            onChange(parsed);
        }}
        className="h-9 w-full rounded-lg border border-sky-200/15 bg-[#061d32] px-3 text-sm text-slate-100 outline-none transition-colors hover:border-sky-300/30 focus-visible:border-sky-400 focus-visible:ring-2 focus-visible:ring-sky-400/40"
      />
      {!valid && (
        <span id={errorId} className="text-rose-300">
          Enter a value from {min} to {max} in increments of {step}.
        </span>
      )}
    </label>
  );
}

/** Histogram and KDE of percentage observations, with the observed shares around the cursor. */
export function DistributionChart({
  title,
  subtitle,
  description,
  axisLabel,
  rangeHeading,
  values,
  upperBound = Infinity,
  cumulative = false,
  zeroLine = false,
  marker,
  settings,
}: {
  title: string;
  /** Names what is measured; the number of windows is appended. */
  subtitle: string;
  /** Accessible name of the plot. */
  description: string;
  axisLabel: string;
  rangeHeading: string;
  values: number[];
  /** Highest possible observation; neither the axis nor the KDE goes beyond it. */
  upperBound?: number;
  /** Plots the likelihood of at most each value instead of the density, on a single 0–100% axis. */
  cumulative?: boolean;
  /** Draws an unlabeled line at 0% when the axis includes it. */
  zeroLine?: boolean;
  /** Reference value drawn as a dotted line. */
  marker: { label: string; value: number | null };
  settings: ReturnType<typeof useDistributionSettings>;
}) {
  const {
    months, setMonths,
    bandwidthTenths, setBandwidthTenths,
    showBuckets, setShowBuckets,
    syncZoom, setSyncZoom,
  } = settings;
  const [showSettings, setShowSettings] = useState(false);
  const plotRef = useRef<SVGSVGElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const tickMeasureRef = useRef<HTMLSpanElement>(null);
  const [{ width: plotWidth, height: plotHeight }, setPlotSize] = useState({ width: 320, height: 0 });
  const [{ width: labelWidth, height: labelHeight }, setLabelSize] = useState({ width: 0, height: 0 });
  const [tickLabelSize, setTickLabelSize] = useState({ width: 0, height: 0 });
  const [hoveredBucket, setHoveredBucket] = useState<DistributionBucket | null>(null);
  const [cursorFraction, setCursorFraction] = useState<number | null>(null);
  const gradientId = useId();
  const distribution = useMemo(
    () => createDistribution(values, bandwidthTenths / 10, upperBound, cumulative),
    [values, bandwidthTenths, upperBound, cumulative],
  );
  const markerInRange = marker.value !== null && distribution !== null &&
    marker.value >= distribution.domainMin && marker.value <= distribution.domainMax;
  const markerText = `${marker.label}: ${marker.value === null ? "N/A" : `${percent(marker.value)}${markerInRange ? "" : " (outside observed range)"}`}`;
  const hasDistribution = distribution !== null;
  useEffect(() => {
    const svg = plotRef.current;
    const label = labelRef.current;
    const tickMeasure = tickMeasureRef.current;
    if (!svg || !label || !tickMeasure) return;
    const observer = new ResizeObserver((entries) => {
      for (const { target, contentRect: { width, height } } of entries) {
        if (target === svg) setPlotSize({ width, height });
        else if (target === label) setLabelSize({ width, height });
        else setTickLabelSize({ width, height });
      }
    });
    observer.observe(svg);
    observer.observe(label);
    observer.observe(tickMeasure);
    return () => observer.disconnect();
  }, [hasDistribution]);

  const hasCursor = cursorFraction !== null;
  useEffect(() => {
    if (!hasCursor) return;
    // Touch pointers cannot hover away, so a tap elsewhere dismisses the readout.
    const dismissOutside = (event: globalThis.PointerEvent) => {
      if (!plotRef.current?.contains(event.target as Node)) setCursorFraction(null);
    };
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [hasCursor]);
  const trackCursor = (event: PointerEvent<SVGSVGElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    if (width > 0) setCursorFraction(Math.min(1, Math.max(0, (event.clientX - left) / width)));
  };

  const plot = useMemo(() => {
    if (!distribution) return null;
    const { buckets, curve, domainMin, domainMax } = distribution;
    let bars = buckets;
    let maxCurve = 1;
    let maxBar = 1;
    if (cumulative) {
      bars = cumulativeBuckets(buckets);
    } else {
      const peakDensity = Math.max(...curve.map((point) => point.y));
      const peakLikelihood = buckets.reduce((peak, bucket) => Math.max(peak, bucket.likelihood), 0);
      // Density times bucket width approximates the KDE's probability mass in a bucket.
      maxBar = Math.min(1, Math.max(peakDensity * BUCKET_WIDTH, peakLikelihood) * 1.1);
      maxCurve = showBuckets
        ? Math.max(peakDensity * 1.1, maxBar / BUCKET_WIDTH)
        : peakDensity * 1.1;
    }
    const x = (value: number) => (value - domainMin) / (domainMax - domainMin) * 1000;
    const y = (value: number) => 230 - value / maxCurve * 230;
    const line = curve.map((point, index) =>
      `${index === 0 ? "M" : "L"} ${x(point.x)} ${y(point.y)}`,
    ).join(" ");
    return {
      x,
      bars,
      maxCurve,
      maxBar,
      line,
      area: `${line} L 1000 230 L 0 230 Z`,
    };
  }, [distribution, showBuckets, cumulative]);
  const curveTick = (fraction: number) =>
    cumulative ? percent(fraction * 100) : formatTickValue((plot?.maxCurve ?? 0) * fraction);
  const showBucketAxis = showBuckets && !cumulative;
  const ticks = useMemo(() => {
    if (!distribution) return [];
    const { domainMin, domainMax } = distribution;
    const first = Math.ceil(domainMin / BUCKET_WIDTH);
    const last = Math.floor(domainMax / BUCKET_WIDTH);
    return Array.from({ length: last - first + 1 }, (_, index) => (first + index) * BUCKET_WIDTH);
  }, [distribution]);
  const longestTickLabel = ticks.reduce((longest, value) =>
    percent(value).length > longest.length ? percent(value) : longest, "");
  const pixelsPerTick = distribution
    ? plotWidth * BUCKET_WIDTH / (distribution.domainMax - distribution.domainMin)
    : 0;
  // Rotate labels before thinning them; thinning is only needed when even rotated labels would overlap.
  const rotateTickLabels = tickLabelSize.width > 0 && pixelsPerTick < tickLabelSize.width + 4;
  const tickLabelStride = rotateTickLabels
    ? Math.max(1, Math.ceil((tickLabelSize.height + 1) / Math.max(pixelsPerTick, 0.001)))
    : 1;

  const hoveredBar = showBuckets && plot && hoveredBucket &&
    plot.bars.includes(hoveredBucket) ? {
      height: hoveredBucket.likelihood / plot.maxBar,
      width: (plot.x(hoveredBucket.upper) - plot.x(hoveredBucket.lower)) / 1000,
      center: plot.x((hoveredBucket.lower + hoveredBucket.upper) / 2) / 10,
      label: number.format(hoveredBucket.likelihood * 100),
    } : null;
  const labelFitsInside = hoveredBar && labelWidth > 0 &&
    hoveredBar.height * plotHeight >= labelHeight + 8 &&
    hoveredBar.width * plotWidth >= labelWidth;

  let cursor = null;
  if (cursorFraction !== null && distribution) {
    const { domainMin, domainMax, sorted } = distribution;
    const value = domainMin + (domainMax - domainMin) * cursorFraction;
    cursor = { fraction: cursorFraction, value, ...observedShares(sorted, value) };
  }

  return (
    <section className="mt-6 w-full max-w-5xl rounded-2xl border border-sky-200/10 bg-gradient-to-br from-slate-900/80 to-[#061d32] p-4 shadow-xl shadow-slate-950/20 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-slate-100 sm:text-xl">{title}</h2>
          <p className="mt-1 text-sm text-slate-400">
            {subtitle} · {number.format(values.length)} {values.length === 1 ? "window" : "windows"}
            {syncZoom ? " · synced to chart" : ""}
          </p>
        </div>
        <button
          type="button"
          aria-label={`${title} settings`}
          aria-expanded={showSettings}
          onClick={() => setShowSettings((current) => !current)}
          className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-lg border border-sky-200/15 bg-slate-900/60 text-slate-300 transition-[color,background-color,border-color,box-shadow] duration-200 hover:border-sky-300/40 hover:bg-slate-800 hover:text-sky-200 hover:shadow-[0_0_14px_rgba(56,189,248,0.2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 active:bg-slate-700"
        >
          <Settings2 size={19} aria-hidden="true" />
        </button>
      </div>

      {showSettings && (
        <div className="mt-5 grid gap-4 rounded-xl border border-sky-200/10 bg-slate-950/40 p-4 sm:grid-cols-2">
          <SettingNumber label="Window (months)" value={months} min={1} max={600} step={1} onChange={setMonths} />
          <SettingNumber label="KDE bandwidth (percentage points)" value={bandwidthTenths / 10} min={0.1} max={100} step={0.1} onChange={(value) => setBandwidthTenths(Math.round(value * 10))} />
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
            <input type="checkbox" checked={showBuckets} onChange={(event) => setShowBuckets(event.target.checked)} className="h-4 w-4 accent-sky-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400" />
            Show 5% buckets
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
            <input type="checkbox" checked={syncZoom} onChange={(event) => setSyncZoom(event.target.checked)} className="h-4 w-4 accent-sky-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400" />
            Sync with chart zoom
          </label>
        </div>
      )}

      {distribution && plot ? (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
            <span className="flex items-center gap-2"><span className="h-0.5 w-5 rounded bg-emerald-300" /> {cumulative ? "Cumulative KDE" : "KDE density"}</span>
            {showBuckets && <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm border border-sky-300/50 bg-sky-400/25" /> 5% buckets</span>}
            <span className="flex items-center gap-2 text-amber-200"><span className="w-5 border-t-2 border-dashed border-amber-300" /> {markerText}</span>
            <span>Bandwidth: {number.format(bandwidthTenths / 10)} pp</span>
          </div>
          <div className="mt-5 grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-1 text-[10px] tabular-nums sm:gap-x-2 sm:text-xs">
            <span className="col-start-1 col-end-3 row-start-1 whitespace-nowrap pb-2 font-medium text-emerald-300">{cumulative ? "Cumulative likelihood" : "Density / pp"}</span>
            <span className="col-start-2 col-end-4 row-start-1 whitespace-nowrap pb-2 text-right font-medium text-sky-300">{showBucketAxis && "Likelihood"}</span>
            <div className={`relative text-right text-slate-400 ${plotHeightClass}`}>
              <span aria-hidden="true" className="invisible block h-0 overflow-hidden whitespace-nowrap">{axisFractions.map((fraction) => <span key={fraction} className="block">{curveTick(fraction)}</span>)}</span>
              {axisFractions.map((fraction) => <span key={fraction} className="absolute right-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${(1 - fraction) * 100}%` }}>{curveTick(fraction)}</span>)}
            </div>
            <div className="relative">
              <svg ref={plotRef} viewBox="0 0 1000 230" preserveAspectRatio="none" role="img" aria-label={`${description}, ${values.length} windows. ${cumulative ? "Cumulative likelihood" : "Density"} on the left.${showBucketAxis ? " Bucket likelihood on the right." : ""} ${markerText}.`} className={`block w-full cursor-crosshair touch-pan-y overflow-visible ${plotHeightClass}`}
                onPointerMove={trackCursor}
                onPointerDown={trackCursor}
                onPointerLeave={(event) => {
                  if (event.pointerType !== "touch") setCursorFraction(null);
                }}
                onPointerCancel={() => setCursorFraction(null)}
              >
                <defs>
                  <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#6ee7b7" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#6ee7b7" stopOpacity="0.01" />
                  </linearGradient>
                </defs>
                {axisFractions.map((fraction) => (
                  <line key={fraction} x1="0" x2="1000" y1={fraction * 230} y2={fraction * 230} stroke="#7dd3fc" strokeOpacity="0.15" vectorEffect="non-scaling-stroke" />
                ))}
                {showBuckets && plot.bars.map((bucket) => {
                  const height = 230 * bucket.likelihood / plot.maxBar;
                  return (
                    <rect key={bucket.lower} x={plot.x(bucket.lower)} y={230 - height} width={Math.max(0, plot.x(bucket.upper) - plot.x(bucket.lower))} height={height}  fill="#38bdf8" fillOpacity="0.2" stroke="#7dd3fc" strokeOpacity="0.5" vectorEffect="non-scaling-stroke"
                      className="transition-[fill-opacity] hover:[fill-opacity:0.35]"
                      onMouseEnter={() => setHoveredBucket(bucket)}
                      onMouseLeave={() => setHoveredBucket(null)}
                    />
                  );
                })}
                {zeroLine && distribution.domainMin <= 0 && distribution.domainMax >= 0 && (
                  <line x1={plot.x(0)} x2={plot.x(0)} y1={0} y2={230} stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                )}
                <path d={plot.area} fill={`url(#${gradientId})`} pointerEvents="none" />
                <path d={plot.line} fill="none" stroke="#6ee7b7" strokeWidth="2.5" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                {markerInRange && marker.value !== null && (
                  <line x1={plot.x(marker.value)} x2={plot.x(marker.value)} y1={0} y2={230} stroke="currentColor" strokeWidth="1.5" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" pointerEvents="none" className="text-amber-300" />
                )}
                {ticks.map((value) => (
                  <line key={value} x1={plot.x(value)} x2={plot.x(value)} y1={230} y2={236} stroke="#7dd3fc" strokeOpacity={0.65} vectorEffect="non-scaling-stroke" />
                ))}
                {cursor && (
                  <line x1={cursor.fraction * 1000} x2={cursor.fraction * 1000} y1={0} y2={230} stroke="#e2e8f0" strokeOpacity="0.35" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                )}
              </svg>
              {cursor && (
                <CumulativeReadout
                  fraction={cursor.fraction}
                  plotWidth={plotWidth}
                  keepClear={hoveredBar ? {
                    start: hoveredBar.center / 100 * plotWidth - labelWidth / 2,
                    end: hoveredBar.center / 100 * plotWidth + labelWidth / 2,
                  } : null}
                  value={percent(cursor.value)}
                  below={percent(cursor.below * 100)}
                  above={percent(cursor.above * 100)}
                />
              )}
              <span
                ref={labelRef}
                aria-hidden="true"
                className={`pointer-events-none absolute w-max -translate-x-1/2 whitespace-nowrap text-center text-xs leading-tight font-semibold tabular-nums text-sky-50 drop-shadow-md ${labelFitsInside ? "translate-y-1/2" : ""}`}
                style={hoveredBar ? {
                  left: `${hoveredBar.center}%`,
                  bottom: labelFitsInside ? `${hoveredBar.height * 50}%` : `calc(${hoveredBar.height * 100}% + 4px)`,
                } : undefined}
              >
                {hoveredBar && <>{hoveredBar.label}<span className="block">%</span></>}
              </span>
            </div>
            <div className={`relative text-slate-400 ${plotHeightClass}`}>
              {showBucketAxis && <span aria-hidden="true" className="invisible block h-0 overflow-hidden whitespace-nowrap">{axisFractions.map((fraction) => <span key={fraction} className="block">{percent(plot.maxBar * fraction * 100)}</span>)}</span>}
              {showBucketAxis && axisFractions.map((fraction) => <span key={fraction} className="absolute left-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${(1 - fraction) * 100}%` }}>{percent(plot.maxBar * fraction * 100)}</span>)}
            </div>
            <span />
            <div
              className={`relative mt-2 text-slate-400 ${rotateTickLabels ? "" : "h-4"}`}
              style={rotateTickLabels ? { height: tickLabelSize.width + 2 } : undefined}
            >
              <span ref={tickMeasureRef} aria-hidden="true" className="invisible absolute whitespace-nowrap leading-none">{longestTickLabel}</span>
              {ticks
                .filter((value) => Math.round(value / BUCKET_WIDTH) % tickLabelStride === 0)
                .map((value) => rotateTickLabels ? (
                  <span key={value} className="absolute top-0 whitespace-nowrap leading-none [writing-mode:vertical-rl]" style={{ left: `${plot.x(value) / 10}%`, transform: "translateX(-50%) rotate(180deg)" }}>{percent(value)}</span>
                ) : (
                  <span key={value} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${plot.x(value) / 10}%` }}>{percent(value)}</span>
                ))}
            </div>
            <span />
          </div>
          <p className="mt-3 text-center text-xs font-medium text-slate-400">{axisLabel}{showBuckets && ` · ${BUCKET_WIDTH} pp per bucket`}</p>
          <details className="mt-5 text-xs text-slate-400">
            <summary className="w-fit cursor-pointer rounded text-sky-300 transition-colors hover:text-sky-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400">View bucket data</summary>
            <div className="mt-3 max-h-48 overflow-auto rounded-lg border border-sky-200/10">
              <table className="w-full text-left tabular-nums">
                <thead className="bg-slate-950/50 text-slate-300"><tr><th className="px-3 py-2">{rangeHeading}</th><th className="px-3 py-2">Windows</th><th className="px-3 py-2">Likelihood</th>{cumulative && <th className="px-3 py-2">Cumulative</th>}</tr></thead>
                <tbody>{distribution.buckets.map((bucket) => <tr key={bucket.lower} className="border-t border-sky-200/10"><td className="px-3 py-2">{percent(bucket.lower)} to {bucket.upper === upperBound ? "" : "<"}{percent(bucket.upper)}</td><td className="px-3 py-2">{bucket.count}</td><td className="px-3 py-2">{percent(bucket.likelihood * 100)}</td>{cumulative && <td className="px-3 py-2">{percent((plot.bars.find((bar) => bar.lower === bucket.lower)?.likelihood ?? 0) * 100)}</td>}</tr>)}</tbody>
              </table>
            </div>
          </details>
        </>
      ) : (
        <div className="mt-6 rounded-xl border border-dashed border-sky-200/15 px-5 py-10 text-center text-sm text-slate-400">
          Not enough valid data for a {months}-month window in this {syncZoom ? "chart view" : "date range"}.
        </div>
      )}
    </section>
  );
}
