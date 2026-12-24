import { formatDate, monthFormatter, numberFormatter } from "@/lib/formatting";
import type { ChartPricePoint } from "@/lib/totalReturn";
import type { DividendPayout, PubliclyTradedSecurityBase } from "@/models/Security";
import type { CSSProperties, ReactNode } from "react";

export interface HoverAnchor {
  x: number;
  y: number;
  axisX: number;
  axisY: number;
  cursorX?: number;
  cursorY?: number;
}

const HOVER_CARD_MIN_LEFT_PX = 54;
const HOVER_CARD_RIGHT_INSET_PX = 48;
const CARD_SURFACE = "rounded-md border border-sky-200/20 bg-[#08243d]/80 text-white shadow-lg";

/**
 * The card of a selected chart point: the date, the main value and optional details below. It expands from where the
 * hover card was. An action (e.g. reporting the data point) sits next to the date and stays clickable.
 */
function ChartSelectedCard({
  anchor,
  chartWidth,
  cardDistance,
  date,
  valueLabel,
  formattedValue,
  action,
  children,
}: {
  anchor: HoverAnchor;
  chartWidth: number;
  cardDistance: number;
  date: string;
  valueLabel: ReactNode;
  formattedValue: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  const halfWidth = Math.min(80, Math.max(0, chartWidth - 16) / 2);
  const left = Math.min(chartWidth - halfWidth, Math.max(halfWidth, anchor.x));
  const top = anchor.y - cardDistance;
  const hoverLeft = Math.min(
    chartWidth - HOVER_CARD_RIGHT_INSET_PX,
    Math.max(HOVER_CARD_MIN_LEFT_PX, anchor.x),
  );
  const animationOrigin = {
    "--chart-card-start-x": `${hoverLeft - left}px`,
    "--chart-card-value-width": `${formattedValue.length}ch`,
  } as CSSProperties;

  return (
    <div
      className="pointer-events-none absolute z-20 w-40 max-w-[calc(100%-1rem)] -translate-x-1/2 -translate-y-full"
      style={{ left, top }}
    >
      <div
        className="chart-selected-card mx-auto w-full overflow-hidden rounded-lg border border-sky-300/30 bg-gradient-to-b from-[#103653]/90 to-[#08243d]/90 px-3 py-2.5 text-white shadow-[0_12px_30px_rgba(0,0,0,0.35),0_0_18px_rgba(56,189,248,0.12)] motion-safe:animate-[chart-card-select_440ms_cubic-bezier(0.22,1,0.36,1)_both]"
        style={animationOrigin}
      >
        <div className="grid motion-safe:animate-[chart-card-details_440ms_cubic-bezier(0.22,1,0.36,1)_both]">
          <div className="min-h-0 overflow-hidden">
            <div className="flex items-start justify-between gap-2 pb-1">
              <p className="text-[11px] font-medium tracking-wide text-sky-200/75">{formatDate(date)}</p>
              {action}
            </div>
          </div>
        </div>
        <p className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2 text-sm font-semibold tabular-nums motion-safe:animate-[chart-card-price_440ms_cubic-bezier(0.22,1,0.36,1)_both]">
          <span className="overflow-hidden whitespace-nowrap text-xs font-medium text-sky-200/80 motion-safe:animate-[chart-card-currency_440ms_cubic-bezier(0.22,1,0.36,1)_both]">{valueLabel}</span>{" "}
          <span className="break-words text-right text-slate-50">{formattedValue}</span>
        </p>
        {children && (
          <div className="grid motion-safe:animate-[chart-card-details_440ms_cubic-bezier(0.22,1,0.36,1)_both]">
            <div className="min-h-0 overflow-hidden">
              <div className="mt-2 space-y-1 border-t border-sky-200/15 pt-2 text-xs tabular-nums text-slate-400">
                {children}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function ChartSelectedPriceCard({
  anchor,
  chartWidth,
  cardDistance,
  point,
  security,
  asTotalReturn,
  action,
}: {
  anchor: HoverAnchor;
  chartWidth: number;
  cardDistance: number;
  point: ChartPricePoint;
  security: PubliclyTradedSecurityBase;
  asTotalReturn: boolean;
  action?: ReactNode;
}) {
  return (
    <ChartSelectedCard
      anchor={anchor}
      chartWidth={chartWidth}
      cardDistance={cardDistance}
      date={point.date}
      valueLabel={asTotalReturn ? "Return" : security.currency?.symbol}
      formattedValue={numberFormatter.format(point.average)}
      action={action}
    >
      {asTotalReturn ? (
        <p className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
          <span>Price</span>{" "}
          <span className="break-words text-right text-slate-200">
            {point.underlyingPrice !== undefined && Number.isFinite(point.underlyingPrice)
              ? [security.currency?.symbol, numberFormatter.format(point.underlyingPrice)].filter(Boolean).join(" ")
              : "N/A"}
          </span>
        </p>
      ) : (
        <>
          <p className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
            <span>High</span>{" "}
            <span className="break-words text-right text-slate-200">{numberFormatter.format(point.high)}</span>
          </p>
          <p className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
            <span>Low</span>{" "}
            <span className="break-words text-right text-slate-200">{numberFormatter.format(point.low)}</span>
          </p>
        </>
      )}
    </ChartSelectedCard>
  );
}

/** The selected dividend payout, styled like the selected price card. */
export function ChartSelectedPayoutCard({
  anchor,
  chartWidth,
  cardDistance,
  payout,
  security,
  action,
}: {
  anchor: HoverAnchor;
  chartWidth: number;
  cardDistance: number;
  payout: DividendPayout;
  security: PubliclyTradedSecurityBase;
  action?: ReactNode;
}) {
  return (
    <ChartSelectedCard
      anchor={anchor}
      chartWidth={chartWidth}
      cardDistance={cardDistance}
      date={payout.payoutDate}
      valueLabel={security.currency?.symbol}
      formattedValue={numberFormatter.format(payout.payoutAmount)}
      action={action}
    />
  );
}

export function ChartPointMarker({
  anchor,
  selected = false,
}: {
  anchor: Pick<HoverAnchor, "x" | "y">;
  selected?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
      style={{ left: anchor.x, top: anchor.y }}
    >
      <div
        className={`h-2 w-2 rounded-full border border-sky-100 bg-sky-300 shadow-[0_0_10px_3px_rgba(56,189,248,0.75)] ${
          selected ? "motion-reduce:scale-[1.4] motion-safe:animate-[chart-point-select_400ms_cubic-bezier(0.22,1,0.36,1)_both]" : ""
        }`}
      />
    </div>
  );
}

export function ChartCrosshair({
  anchor,
  showMarker = false,
  selected = false,
}: {
  anchor: HoverAnchor;
  showMarker?: boolean;
  selected?: boolean;
}) {
  return (
    <>
      {showMarker && (
        <ChartPointMarker anchor={anchor} selected={selected} />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute z-10 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-300/35"
        style={{ left: anchor.x, top: anchor.axisY }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute z-10 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-300/35"
        style={{ left: anchor.axisX, top: anchor.y }}
      />
    </>
  );
}

export function ChartHoverLabels({
  anchor,
  date,
  valueLabel,
  showTimeHoverCard,
  chartWidth,
  cardDistance,
  showValueHoverCard = true,
}: {
  anchor: HoverAnchor;
  date: Date;
  valueLabel: string;
  showTimeHoverCard: boolean;
  chartWidth: number;
  cardDistance: number;
  showValueHoverCard?: boolean;
}) {
  const cardLeft = Math.min(
    chartWidth - HOVER_CARD_RIGHT_INSET_PX,
    Math.max(HOVER_CARD_MIN_LEFT_PX, anchor.x),
  );
  return (
    <>
      {showTimeHoverCard && (
        <div
          className={`pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap px-2 py-1 text-xs font-semibold ${CARD_SURFACE}`}
          style={{ left: cardLeft, top: "88%" }}
        >
          {monthFormatter.format(date)} {date.getUTCDate()}
        </div>
      )}
      {showValueHoverCard && (
        <div
          className={`pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full whitespace-nowrap px-2 py-1 text-xs font-semibold ${CARD_SURFACE}`}
          style={{ left: cardLeft, top: anchor.y - cardDistance }}
        >
          {valueLabel}
        </div>
      )}
    </>
  );
}
