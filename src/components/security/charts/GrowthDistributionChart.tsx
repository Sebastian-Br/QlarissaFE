import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import { Settings2 } from "lucide-react";
import { useDeviceProfile, useDisplaySetting } from "@/hooks/useDisplaySetting";
import { formatTickValue } from "@/lib/axisTicks";
import { BUCKET_WIDTH, calculateSlidingGrowth, createGrowthDistribution } from "@/lib/chart/growthDistribution";
import type { GrowthBucket } from "@/lib/chart/growthDistribution";
import type { ChartPricePoint } from "@/lib/totalReturn";

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const percent = (value: number) => `${number.format(value)}%`;
const axisFractions = [0, 0.25, 0.5, 0.75, 1];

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

export const GrowthDistributionChart = memo(function GrowthDistributionChart({
  history,
  visibleHistory,
  asTotalReturn,
}: {
  history: ChartPricePoint[];
  visibleHistory: ChartPricePoint[];
  asTotalReturn: boolean;
}) {
  const profile = useDeviceProfile();
  const [months, setMonths] = useDisplaySetting(profile, "chart.growthDistribution.windowMonths");
  const [bandwidthTenths, setBandwidthTenths] = useDisplaySetting(profile, "chart.growthDistribution.bandwidthTenths");
  const [showBuckets, setShowBuckets] = useDisplaySetting(profile, "chart.growthDistribution.showBuckets");
  const [syncZoom, setSyncZoom] = useDisplaySetting(profile, "chart.growthDistribution.syncZoom");
  const [showSettings, setShowSettings] = useState(false);
  const plotRef = useRef<SVGSVGElement>(null);
  const [{ width: plotWidth, height: plotHeight }, setPlotSize] = useState({ width: 320, height: 0 });
  const [hoveredBucket, setHoveredBucket] = useState<GrowthBucket | null>(null);
  const gradientId = useId();
  const selectedHistory = syncZoom ? visibleHistory : history;
  const growth = useMemo(() => calculateSlidingGrowth(selectedHistory, months), [selectedHistory, months]);
  const distribution = useMemo(
    () => createGrowthDistribution(growth, bandwidthTenths / 10),
    [growth, bandwidthTenths],
  );
  const hasDistribution = distribution !== null;
  useEffect(() => {
    const svg = plotRef.current;
    if (!svg) return;
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => setPlotSize({ width, height }));
    observer.observe(svg);
    return () => observer.disconnect();
  }, [hasDistribution]);

  const plot = useMemo(() => {
    if (!distribution) return null;
    const { buckets, density, domainMin, domainMax } = distribution;
    const peakDensity = Math.max(...density.map((point) => point.y));
    const peakLikelihood = buckets.reduce((peak, bucket) => Math.max(peak, bucket.likelihood), 0);
    // Density times bucket width approximates the KDE's probability mass in a bucket.
    const maxLikelihood = Math.min(1, Math.max(peakDensity * BUCKET_WIDTH, peakLikelihood) * 1.1);
    const maxDensity = showBuckets
      ? Math.max(peakDensity * 1.1, maxLikelihood / BUCKET_WIDTH)
      : peakDensity * 1.1;
    const x = (value: number) => (value - domainMin) / (domainMax - domainMin) * 1000;
    const y = (value: number) => 230 - value / maxDensity * 230;
    const line = density.map((point, index) =>
      `${index === 0 ? "M" : "L"} ${x(point.x)} ${y(point.y)}`,
    ).join(" ");
    return {
      x,
      maxDensity,
      maxLikelihood,
      line,
      area: `${line} L 1000 230 L 0 230 Z`,
    };
  }, [distribution, showBuckets]);
  const growthTicks = useMemo(() => {
    if (!distribution) return [];
    const { domainMin, domainMax } = distribution;
    const bucketSpan = (domainMax - domainMin) / BUCKET_WIDTH;
    const markStride = Math.max(1, Math.ceil(bucketSpan / 120));
    const pixelsPerMark = plotWidth / bucketSpan * markStride;
    const labelStride = markStride * Math.max(1, Math.ceil(48 / Math.max(1, pixelsPerMark)));
    const first = Math.ceil(domainMin / (BUCKET_WIDTH * markStride)) * markStride;
    const last = Math.floor(domainMax / BUCKET_WIDTH);
    return Array.from({ length: Math.floor((last - first) / markStride) + 1 }, (_, index) => {
      const bucketIndex = first + index * markStride;
      return { value: bucketIndex * BUCKET_WIDTH, labeled: bucketIndex % labelStride === 0 };
    });
  }, [distribution, plotWidth]);

  const hoveredBar = showBuckets && distribution && plot && hoveredBucket &&
    distribution.buckets.includes(hoveredBucket) ? {
      height: hoveredBucket.likelihood / plot.maxLikelihood,
      width: (plot.x(hoveredBucket.upper) - plot.x(hoveredBucket.lower)) / 1000,
      center: plot.x((hoveredBucket.lower + hoveredBucket.upper) / 2) / 10,
      label: percent(hoveredBucket.likelihood * 100),
    } : null;

  return (
    <section className="mt-6 w-full max-w-5xl rounded-2xl border border-sky-200/10 bg-gradient-to-br from-slate-900/80 to-[#061d32] p-4 shadow-xl shadow-slate-950/20 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">Growth analysis</p>
          <h2 className="mt-1 text-lg font-semibold text-slate-100 sm:text-xl">Growth distribution</h2>
          <p className="mt-1 text-sm text-slate-400">
            {months}-month annualized {asTotalReturn ? "total returns" : "price growth"} · {number.format(growth.length)} {growth.length === 1 ? "window" : "windows"}
            {syncZoom ? " · synced to chart" : ""}
          </p>
        </div>
        <button
          type="button"
          aria-label="Growth distribution settings"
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
            <span className="flex items-center gap-2"><span className="h-0.5 w-5 rounded bg-emerald-300" /> KDE density</span>
            {showBuckets && <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm border border-sky-300/50 bg-sky-400/25" /> 5% buckets</span>}
            <span className="flex items-center gap-2 text-amber-200"><span className="w-5 border-t-2 border-dashed border-amber-300" /> Mean: {percent(distribution.mean)}</span>
            <span>Bandwidth: {number.format(bandwidthTenths / 10)} pp</span>
          </div>
          <div className="mt-5 grid grid-cols-[3.5rem_minmax(0,1fr)_3.5rem] gap-x-1 sm:gap-x-2">
            <span className="pb-2 text-[10px] font-medium text-emerald-300 sm:text-xs">Density / pp</span>
            <span />
            <span className="pb-2 text-right text-[10px] font-medium text-sky-300 sm:text-xs">{showBuckets && "Likelihood"}</span>
            <div className="relative h-56 text-right text-[10px] tabular-nums text-slate-400 sm:h-64 sm:text-xs">
              {axisFractions.map((fraction) => <span key={fraction} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - fraction) * 100}%` }}>{formatTickValue(plot.maxDensity * fraction)}</span>)}
            </div>
            <div className="relative">
              <svg ref={plotRef} viewBox="0 0 1000 230" preserveAspectRatio="none" role="img" aria-label={`${months}-month annualized growth distribution, ${growth.length} windows. Density on the left.${showBuckets ? " Bucket likelihood on the right." : ""} Mean growth: ${percent(distribution.mean)}.`} className="block h-56 w-full overflow-visible sm:h-64">
                <defs>
                  <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#6ee7b7" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#6ee7b7" stopOpacity="0.01" />
                  </linearGradient>
                </defs>
                {axisFractions.map((fraction) => (
                  <line key={fraction} x1="0" x2="1000" y1={fraction * 230} y2={fraction * 230} stroke="#7dd3fc" strokeOpacity="0.15" vectorEffect="non-scaling-stroke" />
                ))}
                {showBuckets && distribution.buckets.map((bucket) => {
                  const height = 230 * bucket.likelihood / plot.maxLikelihood;
                  return (
                    <rect key={bucket.lower} x={plot.x(bucket.lower)} y={230 - height} width={Math.max(0, plot.x(bucket.upper) - plot.x(bucket.lower))} height={height} fill="#38bdf8" fillOpacity="0.2" stroke="#7dd3fc" strokeOpacity="0.5" vectorEffect="non-scaling-stroke"
                      className="transition-[fill-opacity] hover:[fill-opacity:0.35]"
                      onMouseEnter={() => setHoveredBucket(bucket)}
                      onMouseLeave={() => setHoveredBucket(null)}
                    />
                  );
                })}
                <path d={plot.area} fill={`url(#${gradientId})`} pointerEvents="none" />
                <path d={plot.line} fill="none" stroke="#6ee7b7" strokeWidth="2.5" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                <line x1={plot.x(distribution.mean)} x2={plot.x(distribution.mean)} y1={0} y2={230} stroke="currentColor" strokeWidth="1.5" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" pointerEvents="none" className="text-amber-300" />
                {growthTicks.map(({ value, labeled }) => (
                  <line key={value} x1={plot.x(value)} x2={plot.x(value)} y1={230} y2={labeled ? 236 : 233} stroke="#7dd3fc" strokeOpacity={labeled ? 0.65 : 0.35} vectorEffect="non-scaling-stroke" />
                ))}
              </svg>
              {hoveredBar && hoveredBar.height * plotHeight >= 24 && hoveredBar.width * plotWidth >= 48 && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -translate-x-1/2 translate-y-1/2 whitespace-nowrap text-xs font-semibold tabular-nums text-sky-50"
                  style={{ left: `${hoveredBar.center}%`, bottom: `${hoveredBar.height * 50}%` }}
                >
                  {hoveredBar.label}
                </span>
              )}
            </div>
            <div className="relative h-56 text-[10px] tabular-nums text-slate-400 sm:h-64 sm:text-xs">
              {showBuckets && axisFractions.map((fraction) => <span key={fraction} className="absolute left-0 -translate-y-1/2" style={{ top: `${(1 - fraction) * 100}%` }}>{percent(plot.maxLikelihood * fraction * 100)}</span>)}
            </div>
            <span />
            <div className="relative mt-2 h-4 text-[10px] tabular-nums text-slate-400 sm:text-xs">
              {growthTicks.filter(({ labeled }) => labeled).map(({ value }) => (
                <span key={value} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${plot.x(value) / 10}%` }}>{percent(value)}</span>
              ))}
            </div>
            <span />
            <span />
            <p className="mt-3 text-center text-xs font-medium text-slate-400">Annualized growth{showBuckets && ` · ${BUCKET_WIDTH} pp per bucket`}</p>
          </div>
          <details className="mt-5 text-xs text-slate-400">
            <summary className="w-fit cursor-pointer rounded text-sky-300 transition-colors hover:text-sky-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400">View bucket data</summary>
            <div className="mt-3 max-h-48 overflow-auto rounded-lg border border-sky-200/10">
              <table className="w-full text-left tabular-nums">
                <thead className="bg-slate-950/50 text-slate-300"><tr><th className="px-3 py-2">Growth range</th><th className="px-3 py-2">Windows</th><th className="px-3 py-2">Likelihood</th></tr></thead>
                <tbody>{distribution.buckets.map((bucket) => <tr key={bucket.lower} className="border-t border-sky-200/10"><td className="px-3 py-2">{percent(bucket.lower)} to &lt;{percent(bucket.upper)}</td><td className="px-3 py-2">{bucket.count}</td><td className="px-3 py-2">{percent(bucket.likelihood * 100)}</td></tr>)}</tbody>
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
});
