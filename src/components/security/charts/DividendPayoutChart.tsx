import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, ChevronDown } from "lucide-react";
import { useChartPointer } from "@/hooks/useChartPointer";
import { useChartViewport } from "@/hooks/useChartViewport";
import {
  PLOT,
  clientToPlotX,
  hoverAnchor,
} from "@/lib/chart/plot";
import { createTimeAxis } from "@/lib/chart/timeAxis";
import { filterByDateBounds } from "@/lib/chart/dateBounds";
import {
  dividendAxisNumberFormatter,
  formatDate,
  numberFormatter,
} from "@/lib/formatting";
import type {
  DividendPayout,
  PubliclyTradedSecurityBase,
} from "@/models/Security";
import {
  ChartAxisLabels,
  ChartGridLines,
  ChartSurface,
  ChartTimeTicks,
} from "./ChartFrame";
import {
  ChartCrosshair,
  ChartHoverLabels,
  ChartPointMarker,
  ChartSelectedPayoutCard,
  type HoverAnchor,
} from "./ChartHover";
import { ChartReportButton } from "./ChartReportButton";
import {
  ChartSettingsButton,
  ChartSettingsPanel,
  type ChartSettingsLabels,
} from "./ChartSettings";
import { useDeviceProfile, useDisplaySetting } from "@/hooks/useDisplaySetting";
import { useGraphSettings } from "@/hooks/useGraphSettings";
import { GraphDataSource } from "@/models/GraphSettings";

const dividendChartLabels: ChartSettingsLabels = {
  startDate: "Dividend chart start date",
  endDate: "Dividend chart end date",
  cardDistance: "Dividend price card distance",
  logScale: "Toggle dividend chart logarithmic scale",
};

interface DividendHover extends HoverAnchor {
  payout: DividendPayout;
}

export function DividendPayoutChart({
  payouts,
  security,
  onReportPayout,
  title = "Dividend payouts",
}: {
  payouts: DividendPayout[];
  security: PubliclyTradedSecurityBase;
  /** The section title, e.g. "Distributions" for an ETF's distribution events. */
  title?: string;
  /** Opens the data correction report for the selected payout; without it, no report symbol is shown. */
  onReportPayout?: (payout: DividendPayout) => void;
}) {
  const history = useMemo(
    () => [...payouts].sort((a, b) => a.payoutDate.localeCompare(b.payoutDate)),
    [payouts],
  );
  const profile = useDeviceProfile();
  const [logScale, setLogScale] = useDisplaySetting(profile, "chart.dividendPayouts.logScale");
  const [cardDistance, setCardDistance] = useDisplaySetting(profile, "chart.dividendPayouts.cardDistance");
  const graphSettings = useGraphSettings(GraphDataSource.DividendPayouts);
  const [isExpanded, setIsExpanded] = useState(true);
  const startDate = graphSettings.settings.bounds?.startDate ?? "";
  const endDate = graphSettings.settings.bounds?.endDate ?? "";
  const [showSettings, setShowSettings] = useState(false);
  const [chartWidth, setChartWidth] = useState(0);
  const [chartSize, setChartSize] = useState<{ width: number; height: number } | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  const filteredPayouts = useMemo(
    () => filterByDateBounds(history, (payout) => payout.payoutDate, startDate, endDate),
    [endDate, history, startDate],
  );
  const viewport = useChartViewport({ items: filteredPayouts, chartRef });
  const { visibleItems: visiblePayouts, setPan, setPointerPosition } = viewport;

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const observer = new ResizeObserver(([entry]) => {
      setChartWidth(entry.contentRect.width);
      const bounds = chart.getBoundingClientRect();
      setChartSize({ width: bounds.width, height: bounds.height });
      setPointerPosition((current) =>
        current ? { ...current, bounds } : null,
      );
    });
    observer.observe(chart);
    return () => observer.disconnect();
  }, [isExpanded, setPointerPosition]);

  const amounts = visiblePayouts.map((payout) => payout.payoutAmount);
  const positiveAmounts = amounts.filter((amount) => amount > 0);
  const useLogScale = logScale && positiveAmounts.length > 0;
  const minValue = amounts.length ? Math.min(...amounts) : 0;
  const maxValue = amounts.length ? Math.max(...amounts) : 0;
  const min = useLogScale ? Math.log(Math.min(...positiveAmounts)) : 0;
  const max = useLogScale ? Math.log(Math.max(...positiveAmounts)) : maxValue;
  const range = max - min || 1;
  const { calendarStart, calendarRange, axisWidth, xForDate, yearTicks, tickLabels, showTimeHoverCard } =
    createTimeAxis({
      firstDate: visiblePayouts[0]?.payoutDate.slice(0, 10),
      lastDate: visiblePayouts.at(-1)?.payoutDate.slice(0, 10),
      chartWidth,
    });

  const yForAmount = (amount: number) => {
    const value = useLogScale
      ? amount > 0
        ? Math.log(amount)
        : min
      : amount;
    return PLOT.top + ((max - value) / range) * PLOT.height;
  };
  const yTicks = useLogScale
    ? [0, 0.33, 0.66, 1].map((ratio, index) => {
        const rawValue = Math.exp(min + (max - min) * ratio);
        const value = index === 0 ? minValue : Math.max(0, rawValue);
        return {
          ratio,
          label: dividendAxisNumberFormatter.format(value),
          position: Math.max(PLOT.top, Math.min(PLOT.bottom, yForAmount(value))),
        };
      })
    : [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
        const value = max * ratio;
        return {
          ratio,
          label: dividendAxisNumberFormatter.format(value),
          position: yForAmount(value),
        };
      });

  const getHover = (clientX: number, _clientY: number, box: DOMRect): DividendHover | null => {
    if (!visiblePayouts.length) return null;
    const chartX = clientToPlotX(box, clientX);
    const hoveredTimestamp =
      calendarStart + ((chartX - PLOT.left) / PLOT.width) * calendarRange;
    const payout = visiblePayouts.reduce((closest, candidate) =>
      Math.abs(
        Date.parse(`${candidate.payoutDate.slice(0, 10)}T00:00:00Z`) -
          hoveredTimestamp,
      ) <
      Math.abs(
        Date.parse(`${closest.payoutDate.slice(0, 10)}T00:00:00Z`) -
          hoveredTimestamp,
      )
        ? candidate
        : closest,
    );
    const position = xForDate(payout.payoutDate);
    const amountY = yForAmount(payout.payoutAmount);
    return { payout, ...hoverAnchor(box, position, amountY) };
  };

  const { hovered, pointerHandlers } = useChartPointer<DividendHover>({
    viewport,
    axisWidth,
    getHover,
    onTap: (next) =>
      setSelectedDate((current) => (!next || current === next.payout.payoutDate ? null : next.payout.payoutDate)),
  });

  // A selection outside the visible range (after panning or changing the bounds) is not shown.
  const selectedPayout = selectedDate
    ? visiblePayouts.find((payout) => payout.payoutDate === selectedDate) ?? null
    : null;
  const selectedAnchor =
    selectedPayout && chartSize
      ? hoverAnchor(chartSize, xForDate(selectedPayout.payoutDate), yForAmount(selectedPayout.payoutAmount))
      : null;

  const hoveredDate = hovered
    ? new Date(`${hovered.payout.payoutDate.slice(0, 10)}T00:00:00Z`)
    : null;

  return (
    <section className="mt-6">
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded((expanded) => !expanded)}
        className={`group flex w-full cursor-pointer items-center justify-between gap-4 rounded-xl border border-sky-200/10 bg-[#061d32] px-4 py-3 text-left transition-[background-color,border-color,box-shadow] duration-200 hover:border-sky-300/30 hover:bg-slate-800/80 hover:shadow-[0_0_14px_rgba(56,189,248,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 active:bg-slate-800 motion-reduce:transition-none ${isExpanded ? "mb-3" : ""}`}
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-400/10 text-emerald-300">
            <BarChart3 size={18} aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold uppercase tracking-wider text-sky-300 group-hover:text-sky-200">
            {title}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2 text-xs font-medium text-slate-400 group-hover:text-slate-200">
          <span>{isExpanded ? "Hide chart" : "Show chart"}</span>
          <ChevronDown
            size={18}
            aria-hidden="true"
            className={`transition-transform duration-200 motion-reduce:transition-none ${isExpanded ? "rotate-180" : ""}`}
          />
        </span>
      </button>
      {isExpanded && (
        <ChartSurface chartRef={chartRef} handlers={pointerHandlers}>
          <ChartSettingsButton
            label="Toggle dividend chart settings"
            expanded={showSettings}
            onToggle={() => setShowSettings((current) => !current)}
          />
          {showSettings && (
            <ChartSettingsPanel
              labels={dividendChartLabels}
              startDate={startDate}
              endDate={endDate}
              cardDistance={cardDistance}
              logScale={logScale}
              onStartDateChange={(value) => {
                setPan(0);
                graphSettings.updateBounds({
                  startDate: value || null,
                  endDate: endDate || null,
                  start: graphSettings.settings.bounds?.start ?? null,
                  end: graphSettings.settings.bounds?.end ?? null,
                });
              }}
              onEndDateChange={(value) => {
                setPan(0);
                graphSettings.updateBounds({
                  startDate: startDate || null,
                  endDate: value || null,
                  start: graphSettings.settings.bounds?.start ?? null,
                  end: graphSettings.settings.bounds?.end ?? null,
                });
              }}
              onCardDistanceChange={setCardDistance}
              onLogScaleToggle={() => setLogScale(!logScale)}
            />
          )}
          {visiblePayouts.length > 0 ? (
            <>
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                role="img"
                aria-label={`${security.name} ${title.toLowerCase()} chart`}
                className="pointer-events-none h-full w-full overflow-visible"
              >
                <ChartGridLines yTicks={yTicks} />
                {visiblePayouts.map((payout) => {
                  const isHovered = hovered?.payout.id === payout.id || selectedPayout?.id === payout.id;
                  const position = xForDate(payout.payoutDate);
                  const width = Math.min(
                    1.25,
                    (60 / calendarRange) * PLOT.width * 86_400_000,
                  );
                  const amountY = yForAmount(payout.payoutAmount);
                  return (
                    <rect
                      key={payout.id}
                      x={position - width / 2}
                      y={amountY}
                      width={width}
                      height={PLOT.bottom - amountY}
                      rx="0.35"
                      fill={isHovered ? "#6ee7b7" : "#34d399"}
                      style={
                        isHovered
                          ? { filter: "drop-shadow(0 0 6px rgba(52, 211, 153, 0.9))" }
                          : undefined
                      }
                    >
                      <title>
                        {formatDate(payout.payoutDate)} · {numberFormatter.format(payout.payoutAmount)}
                      </title>
                    </rect>
                  );
                })}
                <ChartTimeTicks yearTicks={yearTicks} tickLabels={tickLabels} />
              </svg>
              {hovered &&
                visiblePayouts.some((payout) => payout.id === hovered.payout.id) && (
                  <ChartCrosshair anchor={hovered} />
                )}
              {hovered && hoveredDate && (
                <ChartHoverLabels
                  anchor={hovered}
                  date={hoveredDate}
                  valueLabel={numberFormatter.format(hovered.payout.payoutAmount)}
                  showValueHoverCard={hovered.payout.id !== selectedPayout?.id}
                  showTimeHoverCard={showTimeHoverCard}
                  chartWidth={chartWidth}
                  cardDistance={cardDistance}
                />
              )}
              <ChartAxisLabels
                yTicks={yTicks}
                yearTicks={yearTicks}
                tickLabels={tickLabels}
              />
              {selectedPayout && selectedAnchor && (
                <>
                  <ChartPointMarker key={`marker-${selectedPayout.payoutDate}`} anchor={selectedAnchor} selected />
                  <ChartSelectedPayoutCard
                    key={`card-${selectedPayout.payoutDate}`}
                    anchor={selectedAnchor}
                    chartWidth={chartSize?.width ?? chartWidth}
                    cardDistance={cardDistance}
                    payout={selectedPayout}
                    security={security}
                    action={onReportPayout && (
                      <ChartReportButton
                        label={`Report incorrect dividend payout of ${selectedPayout.payoutDate.slice(0, 10)}`}
                        onClick={() => onReportPayout(selectedPayout)}
                      />
                    )}
                  />
                </>
              )}
            </>
          ) : (
            <div className="grid h-full place-items-center text-sm text-slate-400">
              No dividend payouts in this date range.
            </div>
          )}
        </ChartSurface>
      )}
    </section>
  );
}
