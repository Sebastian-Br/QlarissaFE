import { formatDate, monthFormatter, numberFormatter } from "@/lib/formatting";
import type { DailyPrice, PubliclyTradedSecurityBase } from "@/models/Security";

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

export function ChartSelectedPriceCard({
  anchor,
  chartWidth,
  cardDistance,
  point,
  security,
  asTotalReturn,
}: {
  anchor: HoverAnchor;
  chartWidth: number;
  cardDistance: number;
  point: DailyPrice;
  security: PubliclyTradedSecurityBase;
  asTotalReturn: boolean;
}) {
  const halfWidth = Math.min(64, chartWidth / 2);
  const left = Math.min(chartWidth - halfWidth, Math.max(halfWidth, anchor.x));

  return (
    <div
      className="pointer-events-none absolute z-20 w-28 max-w-[calc(100%-1rem)] -translate-x-1/2 -translate-y-full"
      style={{ left, top: Math.max(104, anchor.y - cardDistance) }}
    >
      <div className={`${CARD_SURFACE} origin-bottom px-2.5 py-2 motion-safe:animate-[chart-card-select_400ms_cubic-bezier(0.22,1,0.36,1)_both]`}>
        <p className="text-xs text-slate-400">{formatDate(point.date)}</p>
        <p className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-sm font-semibold">
          <span>{!asTotalReturn && security.currency?.symbol}</span>{" "}
          <span className="break-words text-right">{numberFormatter.format(point.average)}</span>
        </p>
        {!asTotalReturn && (
          <div className="mt-1 text-xs text-slate-400">
            <p className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
              <span>High</span>{" "}
              <span className="break-words text-right">{numberFormatter.format(point.high)}</span>
            </p>
            <p className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
              <span>Low</span>{" "}
              <span className="break-words text-right">{numberFormatter.format(point.low)}</span>
            </p>
          </div>
        )}
      </div>
    </div>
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
          selected ? "motion-reduce:scale-[1.6] motion-safe:animate-[chart-point-select_400ms_cubic-bezier(0.22,1,0.36,1)_both]" : ""
        }`}
      />
    </div>
  );
}

export function ChartCrosshair({
  anchor,
  showMarker = false,
}: {
  anchor: HoverAnchor;
  showMarker?: boolean;
}) {
  return (
    <>
      {showMarker && (
        <ChartPointMarker anchor={anchor} />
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
          style={{ left: cardLeft, top: Math.max(18, anchor.y - cardDistance) }}
        >
          {valueLabel}
        </div>
      )}
    </>
  );
}
