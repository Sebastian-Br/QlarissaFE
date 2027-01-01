import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { Info } from "lucide-react";
import { useChartPointer } from "@/hooks/useChartPointer";
import { useChartViewport } from "@/hooks/useChartViewport";
import {
  PRICE_PLOT,
  clientToPlotX,
  clientToPlotY,
  circleTouchesPlot,
  findHoveredPlotIndex,
  hoverAnchor,
  isInsidePlot,
} from "@/lib/chart/plot";
import {
  createTimeAxis,
  dateToPlotX,
  nearestDateIndexAtPlotX,
} from "@/lib/chart/timeAxis";
import { getPriceChartHistory } from "@/lib/chart/dateBounds";
import { calculateVisibleCagr } from "@/lib/chart/cagr";
import {
  reduceChartComparison,
  type ChartComparisonAction,
  type ChartComparisonSelection,
} from "@/lib/chart/comparison";
import type { ChartPricePoint } from "@/lib/totalReturn";
import {
  axisNumberFormatter,
  numberFormatter,
} from "@/lib/formatting";
import type {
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
  ChartSelectedPriceCard,
  type HoverAnchor,
} from "./ChartHover";
import {
  ChartSettingsButton,
  ChartSettingsPanel,
  HoverBehaviorSelector,
  type ChartSettingsLabels,
} from "./ChartSettings";
import { formatTickValue, roundTickValue } from "@/lib/axisTicks";
import { TotalReturnSettings } from "./TotalReturnSettings";
import { ChartComparison } from "./ChartComparison";
import { ChartReportButton } from "./ChartReportButton";
import { GrowthDistributionChart } from "./GrowthDistributionChart";
import { DrawdownDistributionChart } from "./DrawdownDistributionChart";
import { useDeviceProfile, useDisplaySetting } from "@/hooks/useDisplaySetting";
import type { useGraphSettings } from "@/hooks/useGraphSettings";
import { GraphDataSource } from "@/models/GraphSettings";

const priceChartLabels: ChartSettingsLabels = {
  startDate: "Chart start date",
  endDate: "Chart end date",
  cardDistance: "Price card distance",
  logScale: "Toggle logarithmic scale",
};

const cagrFormatter = new Intl.NumberFormat(undefined, {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

interface PriceHover extends HoverAnchor {
  point: ChartPricePoint;
}

interface PlotPoint {
  point: ChartPricePoint;
  date: string;
  x: number;
  y: number;
}

type TimeAxis = ReturnType<typeof createTimeAxis>;

const isChartOverlay = (target: EventTarget) =>
  target instanceof Element && target.closest("[data-chart-overlay]") !== null;

const PriceSeries = memo(function PriceSeries({
  name,
  asTotalReturn,
  path,
  dynamicRadiusPercent,
  cursorPixel,
  showDynamicCircle,
  dynamicCircleTouches,
  yTicks,
  yearTicks,
  tickLabels,
}: {
  name: string;
  asTotalReturn: boolean;
  path: string;
  dynamicRadiusPercent: number;
  cursorPixel: { x: number; y: number; chartHeight: number } | null;
  showDynamicCircle: boolean;
  dynamicCircleTouches: boolean;
  yTicks: { ratio: number; position: number }[];
  yearTicks: TimeAxis["yearTicks"];
  tickLabels: TimeAxis["tickLabels"];
}) {
  const circlePixelRadius =
    cursorPixel
      ? (cursorPixel.chartHeight - 26) *
        (PRICE_PLOT.height / 100) *
        (dynamicRadiusPercent / 100)
      : 0;
  return (
    <>
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      role="img"
      aria-label={`${name} ${asTotalReturn ? "total return" : "price history"} chart`}
      className="pointer-events-none h-full w-full overflow-visible"
    >
      <ChartGridLines yTicks={yTicks} plotTop={PRICE_PLOT.top} />
      <path
        d={path}
        fill="none"
        stroke="#38bdf8"
        strokeWidth="0.75"
        vectorEffect="non-scaling-stroke"
      />
      <ChartTimeTicks yearTicks={yearTicks} tickLabels={tickLabels} />
    </svg>
    {showDynamicCircle && cursorPixel && (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute z-10 rounded-full border border-dashed"
        style={{
          left: cursorPixel.x,
          top: cursorPixel.y,
          width: circlePixelRadius * 2,
          height: circlePixelRadius * 2,
          transform: "translate(-50%, -50%)",
          borderColor: dynamicCircleTouches ? "#38bdf8" : "#7dd3fc",
          opacity: dynamicCircleTouches ? 1 : 0.75,
        }}
      />
    )}
    </>
  );
});

export function PriceHistoryChart({
  security,
  priceHistory,
  livePriceDate,
  graphSettings,
  asTotalReturn,
  onReportDataPoint,
  canReportDate,
}: {
  security: PubliclyTradedSecurityBase;
  priceHistory: ChartPricePoint[];
  livePriceDate: string | null;
  graphSettings: ReturnType<typeof useGraphSettings>;
  /** Whether priceHistory holds total-return values (no OHLC data) rather than prices. */
  asTotalReturn: boolean;
  /** Opens the data correction report for the selected date; without it, no report symbol is shown. */
  onReportDataPoint?: (date: string) => void;
  /** Whether the selected date can be reported, e.g. not for a live price that is not stored yet. Defaults to all dates. */
  canReportDate?: (date: string) => boolean;
}) {
  const profile = useDeviceProfile();
  const [logScale, setLogScale] = useDisplaySetting(profile, "chart.security.logScale");
  const [cardDistance, setCardDistance] = useDisplaySetting(profile, "chart.security.cardDistance");
  const [hoverBehavior, setHoverBehavior] = useDisplaySetting(profile, "chart.security.hover.behavior");
  const [dynamicRadius, setDynamicRadius] = useDisplaySetting(profile, "chart.security.hover.dynamicRadius");
  const securitySettings = graphSettings.settings.dataSource === GraphDataSource.Security
    ? graphSettings.settings
    : null;
  const startDate = graphSettings.settings.bounds?.startDate ?? "";
  const endDate = graphSettings.settings.bounds?.endDate ?? "";
  const filteredHistory = useMemo(
    () => getPriceChartHistory(priceHistory, startDate, endDate),
    [endDate, priceHistory, startDate],
  );
  const [cursorPlot, setCursorPlot] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [showSettings, setShowSettings] = useState(false);
  const [selected, setSelected] = useState<PriceHover | null>(null);
  const [comparison, setComparison] = useState<ChartComparisonSelection | null>(null);
  const comparisonRef = useRef<ChartComparisonSelection | null>(null);
  const comparisonPointer = useRef<number | null>(null);
  const [chartWidth, setChartWidth] = useState(0);
  const [chartSize, setChartSize] = useState<{ width: number; height: number } | null>(null);
  const [cursorPixel, setCursorPixel] = useState<{
    x: number;
    y: number;
    chartHeight: number;
  } | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  const updateComparison = useCallback((action: ChartComparisonAction) => {
    const next = reduceChartComparison(comparisonRef.current, action);
    comparisonRef.current = next;
    setComparison(next);
  }, []);

  useEffect(() => {
    const clearComparison = () => {
      comparisonPointer.current = null;
      updateComparison({ type: "end" });
    };
    const dismissOutside = (event: globalThis.PointerEvent) => {
      if (
        event.button === 0 &&
        comparisonRef.current?.locked &&
        (!(event.target instanceof Node) ||
          !chartRef.current?.contains(event.target) ||
          isChartOverlay(event.target))
      ) updateComparison({ type: "clear" });
    };
    window.addEventListener("blur", clearComparison);
    document.addEventListener("pointerdown", dismissOutside, true);
    return () => {
      window.removeEventListener("blur", clearComparison);
      document.removeEventListener("pointerdown", dismissOutside, true);
    };
  }, [updateComparison]);

  const indexAtPlotX = useCallback(
    (plotX: number, items: ChartPricePoint[]) =>
      nearestDateIndexAtPlotX(items, plotX),
    [],
  );
  const viewport = useChartViewport({
    items: filteredHistory,
    chartRef,
    indexAtPlotX,
    plot: PRICE_PLOT,
  });
  const { visibleItems: visibleHistory, setPan } = viewport;
  const { setPointerPosition } = viewport;
  const cagr = useMemo(() => calculateVisibleCagr(visibleHistory), [visibleHistory]);
  // The distribution charts follow a zoom or pan step after the price chart has been drawn.
  const deferredVisibleHistory = useDeferredValue(visibleHistory);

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
  }, [setPointerPosition]);

  useEffect(() => {
    if (
      livePriceDate &&
      (!startDate || livePriceDate >= startDate) &&
      (!endDate || livePriceDate <= endDate)
    ) {
      setPan(0);
    }
  }, [endDate, livePriceDate, setPan, startDate]);

  useEffect(() => {
    if (
      selected &&
      !visibleHistory.some((point) => point.date === selected.point.date)
    )
      setSelected(null);
  }, [selected, visibleHistory]);

  const visibleIds = useMemo(
    () => new Set(visibleHistory.map((point) => point.date)),
    [visibleHistory],
  );

  const scale = useMemo(() => {
    const values = visibleHistory
      .map((item) => item.average)
      .filter((value) => Number.isFinite(value));
    const canUseLog =
      logScale && values.length > 0 && values.every((value) => value > 0);
    const minValue = values.length ? Math.min(...values) : 1;
    const maxValue = values.length ? Math.max(...values) : 1;
    const min = canUseLog ? Math.log(minValue) : 0;
    const max = canUseLog ? Math.log(maxValue) : maxValue;
    const range = max - min || 1;
    const toY = (value: number) =>
      PRICE_PLOT.top +
      ((max - (canUseLog ? Math.log(value) : value)) / range) * PRICE_PLOT.height;
    return { canUseLog, minValue, min, max, toY };
  }, [logScale, visibleHistory]);

  const timeAxis = useMemo(
    () =>
      createTimeAxis({
        firstDate: visibleHistory[0]?.date,
        lastDate: visibleHistory.at(-1)?.date,
        chartWidth,
      }),
    [chartWidth, visibleHistory],
  );
  const { calendarStart, calendarRange, axisWidth, yearTicks, tickLabels, showTimeHoverCard } =
    timeAxis;

  const plotPoints = useMemo<PlotPoint[]>(
    () =>
      visibleHistory.map((point) => ({
        point,
        date: point.date,
        x: dateToPlotX(point.date, calendarStart, calendarRange),
        y: scale.toY(point.average),
      })),
    [calendarRange, calendarStart, scale, visibleHistory],
  );
  const path = useMemo(
    () =>
      plotPoints
        .map(({ x, y }, index) => `${index === 0 ? "M" : "L"} ${x} ${y}`)
        .join(" "),
    [plotPoints],
  );

  const yTicks = useMemo(() => {
    const { canUseLog, minValue, min, max, toY } = scale;
    return canUseLog
      ? [0, 0.33, 0.66, 1].map((ratio, index) => {
          const rawValue = Math.exp(min + (max - min) * ratio);
          const value = asTotalReturn
            ? index === 0 ? minValue : roundTickValue(rawValue)
            : index === 0 ? minValue : Math.max(1, Math.round(rawValue));
          return {
            ratio,
            value,
            label: asTotalReturn
              ? formatTickValue(value)
              : index === 0
                ? numberFormatter.format(value)
                : axisNumberFormatter.format(value),
            position: Math.max(PRICE_PLOT.top, Math.min(PRICE_PLOT.bottom, toY(value))),
          };
        })
      : [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const value = asTotalReturn ? roundTickValue(max * ratio) : Math.round(max * ratio);
          return {
            ratio,
            value,
            label: asTotalReturn ? formatTickValue(value) : axisNumberFormatter.format(value),
            position: toY(value),
          };
        });
  }, [scale, asTotalReturn]);

  const selectedPoint = useMemo(() => {
    if (!selected) return null;
    const plot = plotPoints.find((item) => item.point.date === selected.point.date);
    return plot ?? null;
  }, [plotPoints, selected]);
  const selectedAnchor =
    selectedPoint && chartSize
      ? hoverAnchor(chartSize, selectedPoint.x, selectedPoint.y)
      : null;

  const comparisonPoints = useMemo(() => {
    if (!comparison || !chartSize) return null;
    const first = plotPoints.find((item) => item.date === comparison.first);
    const second = plotPoints.find((item) => item.date === comparison.second);
    return {
      first: first ? { point: first.point, anchor: hoverAnchor(chartSize, first.x, first.y) } : null,
      second: second ? { point: second.point, anchor: hoverAnchor(chartSize, second.x, second.y) } : null,
    };
  }, [chartSize, comparison, plotPoints]);

  const getHover = useCallback(
    (clientX: number, clientY: number, box: DOMRect): PriceHover | null => {
      if (!plotPoints.length) return null;
      if (hoverBehavior === "never") return null;
      if (!isInsidePlot(box, clientX, clientY, PRICE_PLOT)) return null;
      const cursorX = clientToPlotX(box, clientX);
      const cursorY = clientToPlotY(box, clientY, PRICE_PLOT);
      const plotIndex = findHoveredPlotIndex(
        plotPoints,
        cursorX,
        cursorY,
        dynamicRadius,
        hoverBehavior === "always",
        (box.width - 26) / 100,
        (box.height - 26) / 100,
        PRICE_PLOT,
      );
      if (plotIndex < 0) return null;
      const plot = plotPoints[plotIndex];
      return {
        point: plot.point,
        cursorX,
        cursorY,
        ...hoverAnchor(box, plot.x, plot.y),
      };
    },
    [
      hoverBehavior,
      dynamicRadius,
      plotPoints,
    ],
  );

  const { hovered, pointerHandlers } = useChartPointer<PriceHover>({
    viewport,
    axisWidth,
    getHover,
    onTap: (next) => {
      if (comparisonRef.current?.locked) {
        updateComparison({ type: "clear" });
        return;
      }
      setSelected((current) =>
        !next
          ? null
          : current?.point.date === next.point.date
            ? null
            : next,
      );
    },
  });

  const surfaceHandlers = {
    ...pointerHandlers,
    onPointerLeave: () => {
      pointerHandlers.onPointerLeave();
      setCursorPlot(null);
      setCursorPixel(null);
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      if (comparisonPointer.current === event.pointerId) {
        if (comparisonRef.current?.locked && event.button === 0) {
          if (event.buttons & 1) pointerHandlers.onPointerDown(event);
          else pointerHandlers.onPointerUp(event);
          return;
        }
        if (event.button === 0 && (event.buttons & 1)) {
          const next = getHover(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());
          updateComparison({ type: "move", second: next?.point.date ?? null });
          updateComparison({ type: "lock" });
          return;
        }
        if (comparisonRef.current?.locked) {
          pointerHandlers.onPointerMove(event);
          return;
        }
        if (!(event.buttons & 2)) {
          comparisonPointer.current = null;
          updateComparison({ type: "end" });
          if (event.currentTarget.hasPointerCapture(event.pointerId))
            event.currentTarget.releasePointerCapture(event.pointerId);
          return;
        }
        const next = getHover(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());
        updateComparison({ type: "move", second: next?.point.date ?? null });
        return;
      }
      if (isChartOverlay(event.target)) {
        setPointerPosition(null);
        setCursorPlot(null);
        setCursorPixel(null);
        return;
      }
      const box = chartRef.current?.getBoundingClientRect();
      if (box) {
        setCursorPlot({
          x: clientToPlotX(box, event.clientX),
          y: clientToPlotY(box, event.clientY, PRICE_PLOT),
        });
        setCursorPixel({
          x: event.clientX - box.left,
          y: event.clientY - box.top,
          chartHeight: box.height,
        });
      }
      pointerHandlers.onPointerMove(event);
    },
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      if (comparisonRef.current?.locked) {
        if (event.button === 0) pointerHandlers.onPointerDown(event);
        return;
      }
      if (event.button !== 2) {
        pointerHandlers.onPointerDown(event);
        return;
      }
      if (event.buttons !== 2 || isChartOverlay(event.target)) return;
      const initial = getHover(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());
      if (!initial) return;
      event.preventDefault();
      comparisonPointer.current = event.pointerId;
      updateComparison({ type: "start", first: initial.point.date });
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerUp: (event: PointerEvent<HTMLDivElement>) => {
      if (comparisonPointer.current === event.pointerId && !(event.buttons & 2)) {
        comparisonPointer.current = null;
        updateComparison({ type: "end" });
        pointerHandlers.onPointerMove(event);
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          event.currentTarget.releasePointerCapture(event.pointerId);
        return;
      }
      pointerHandlers.onPointerUp(event);
    },
    onPointerCancel: () => {
      comparisonPointer.current = null;
      updateComparison({ type: "end" });
      pointerHandlers.onPointerCancel();
    },
    onLostPointerCapture: () => {
      comparisonPointer.current = null;
      updateComparison({ type: "end" });
      pointerHandlers.onLostPointerCapture();
    },
  };

  const dynamicCircleRadius =
    (PRICE_PLOT.height * dynamicRadius) / 100;
  const dynamicCircleTouches = useMemo(
    () => {
      if (!cursorPlot) return false;
      const chart = chartRef.current?.getBoundingClientRect();
      if (!chart) return false;
      return circleTouchesPlot(
        plotPoints,
        cursorPlot.x,
        cursorPlot.y,
        dynamicCircleRadius,
        (chart.width - 26) / 100,
        (chart.height - 26) / 100,
        PRICE_PLOT,
      );
    },
    [cursorPlot, dynamicCircleRadius, plotPoints],
  );

  const hoveredDateKey = hovered?.point.date;
  const hoveredDate = useMemo(
    () => (hoveredDateKey ? new Date(`${hoveredDateKey}T00:00:00Z`) : null),
    [hoveredDateKey],
  );

  const axisLabels = useMemo(
    () => (
      <ChartAxisLabels
        yTicks={yTicks}
        yearTicks={yearTicks}
        tickLabels={tickLabels}
      />
    ),
    [tickLabels, yTicks, yearTicks],
  );

  return (
    <>
    <section className="relative">
      <ChartSurface
        chartRef={chartRef}
        handlers={surfaceHandlers}
        height="clamp(22rem, 60.5vw, 37.125rem)"
      >
        <div className="pointer-events-none absolute left-4 right-16 top-4 z-10 flex items-start justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-100 sm:text-xl">
            {asTotalReturn ? "Total returns" : "Prices"}
          </h2>
          <div className="flex min-w-0 items-center gap-2 rounded-lg border border-sky-200/20 bg-[#08243d]/95 px-3 py-1.5 shadow-lg">
            <span className="text-xs font-medium text-slate-400">CAGR</span>
            <span className="truncate text-sm font-semibold text-slate-100">
              {cagr === null ? "N/A" : cagrFormatter.format(cagr)}
            </span>
          </div>
        </div>
        <ChartSettingsButton
          label="Toggle chart settings"
          expanded={showSettings}
          onToggle={() => setShowSettings((current) => !current)}
        />
        {visibleHistory.length > 1 ? (
          <>
            <PriceSeries
              name={security.name}
              asTotalReturn={asTotalReturn}
              path={path}
              dynamicRadiusPercent={dynamicRadius}
              cursorPixel={cursorPixel}
              showDynamicCircle={showSettings && hoverBehavior === "dynamic"}
              dynamicCircleTouches={dynamicCircleTouches}
              yTicks={yTicks}
              yearTicks={yearTicks}
              tickLabels={tickLabels}
            />
            {selected && selectedAnchor && selected.point.date !== comparison?.first && (
              <ChartPointMarker key={`marker-${selected.point.date}`} anchor={selectedAnchor} selected />
            )}
            {comparisonPoints?.first && (
              <ChartCrosshair anchor={comparisonPoints.first.anchor} showMarker selected={comparison?.locked} />
            )}
            {comparisonPoints?.second && comparison?.first !== comparison?.second && (
              <ChartCrosshair anchor={comparisonPoints.second.anchor} showMarker selected={comparison?.locked} />
            )}
            {comparisonPoints?.first && comparisonPoints.second && comparison?.first !== comparison?.second && (
              <ChartComparison
                first={comparisonPoints.first}
                second={comparisonPoints.second}
                currency={security.currency?.symbol}
                asTotalReturn={asTotalReturn}
              />
            )}
            {!comparison && hovered && visibleIds.has(hovered.point.date) && (
              <ChartCrosshair
                anchor={hovered}
                showMarker={hovered.point.date !== selected?.point.date}
              />
            )}
            {!comparison && hovered && hoveredDate && (
              <ChartHoverLabels
                anchor={hovered}
                date={hoveredDate}
                valueLabel={numberFormatter.format(hovered.point.average)}
                showTimeHoverCard={showTimeHoverCard}
                chartWidth={chartWidth}
                cardDistance={cardDistance}
                showValueHoverCard={hovered.point.date !== selected?.point.date}
              />
            )}
            {axisLabels}
            {!comparison && selected && selectedAnchor && selectedPoint && (
              <ChartSelectedPriceCard
                key={`card-${selected.point.date}`}
                anchor={selectedAnchor}
                chartWidth={chartSize?.width ?? chartWidth}
                cardDistance={cardDistance}
                point={selectedPoint.point}
                security={security}
                asTotalReturn={asTotalReturn}
                action={onReportDataPoint && (!canReportDate || canReportDate(selectedPoint.point.date)) && (
                  <ChartReportButton
                    label={`Report incorrect data of ${selectedPoint.point.date}`}
                    onClick={() => onReportDataPoint(selectedPoint.point.date)}
                  />
                )}
              />
            )}
          </>
        ) : (
          <div className="grid h-full place-items-center p-6 text-center">
            <div>
              <Info className="mx-auto text-sky-300" size={22} />
              <p className="mt-3 font-medium text-slate-200">
                Not enough price data
              </p>
              <p className="mt-1 text-sm text-slate-500">
                At least two daily prices are needed to draw the chart.
              </p>
            </div>
          </div>
        )}
      </ChartSurface>
      {showSettings && (
        <ChartSettingsPanel
          labels={priceChartLabels}
          startDate={startDate}
          endDate={endDate}
          cardDistance={cardDistance}
          logScale={logScale}
          liveUpdateWarning
          fitContent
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
        >
          {securitySettings && (
            <TotalReturnSettings
              enabled={securitySettings.asTotalReturn}
              baseValue={securitySettings.totalReturnBaseValue}
              disabled={!graphSettings.ready}
              onEnabledChange={(enabled) => {
                setSelected(null);
                graphSettings.updateTotalReturn({ asTotalReturn: enabled });
              }}
              onBaseValueChange={(value) => {
                setSelected(null);
                graphSettings.updateTotalReturn({ totalReturnBaseValue: value });
              }}
            />
          )}
          <HoverBehaviorSelector
            behavior={hoverBehavior}
            dynamicRadius={dynamicRadius}
            onBehaviorChange={setHoverBehavior}
            onDynamicRadiusChange={setDynamicRadius}
          />
        </ChartSettingsPanel>
      )}
    </section>
    <GrowthDistributionChart
      history={filteredHistory}
      visibleHistory={deferredVisibleHistory}
      asTotalReturn={asTotalReturn}
    />
    <DrawdownDistributionChart
      history={filteredHistory}
      visibleHistory={deferredVisibleHistory}
      asTotalReturn={asTotalReturn}
    />
    </>
  );
}
