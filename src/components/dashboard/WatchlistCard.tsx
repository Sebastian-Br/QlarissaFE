"use client";

import { History, Info, Lock, Unlock } from "lucide-react";
import Link from "next/link";
import type { KeyboardEvent, PointerEvent } from "react";
import MovementSignal from "@/components/MovementSignal";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatWatchlistPrice } from "@/lib/currency";
import type { ExpansionDirection, Point, Size } from "@/lib/dashboardLayout";
import type { LivePrice } from "@/lib/livePrices";
import { rankWatchlistMovers, type WatchlistMover } from "@/lib/pinnedWatchlists";
import type { Watchlist } from "@/models/Watchlist";

const MOVERS_PER_DIRECTION = 5;

/** Default (collapsed) footprint used for docking and overlap checks. */
export const WATCHLIST_CARD_SIZE: Size = { width: 80, height: 560 };
/** Expanded overlay footprint. Expansion is horizontal only and never affects the layout. */
export const WATCHLIST_CARD_EXPANDED_SIZE: Size = { width: 480, height: WATCHLIST_CARD_SIZE.height };

function CollapsedFace({
  watchlist,
  winner,
  loser,
}: {
  watchlist: Watchlist;
  winner?: WatchlistMover;
  loser?: WatchlistMover;
}) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 left-0 flex min-h-0 w-20 flex-col items-center justify-between gap-1 py-2"
    >
      <div className="pinned-watchlist-movement flex shrink-0 flex-col items-center gap-1">
        {winner && <MovementSignal mover={winner} compact />}
        <span className="max-w-[72px] truncate text-xs font-semibold text-emerald-300">
          {winner?.symbol ?? "—"}
        </span>
      </div>
      <span className="min-h-0 overflow-hidden whitespace-nowrap text-base font-bold tracking-[0.12em] text-slate-200 [text-orientation:upright] [writing-mode:vertical-rl]">
        {watchlist.name}
      </span>
      <div className="pinned-watchlist-movement flex shrink-0 flex-col items-center gap-1">
        <span className="max-w-[72px] truncate text-xs font-semibold text-rose-300">
          {loser?.symbol ?? "—"}
        </span>
        {loser && <MovementSignal mover={loser} compact />}
      </div>
    </div>
  );
}

function MoverRow({ mover }: { mover: WatchlistMover }) {
  return (
    <Link
      href={`/security/${mover.securityId}`}
      aria-label={`View ${mover.name} details`}
      onClick={(event) => event.stopPropagation()}
      className="pinned-watchlist-row flex cursor-pointer items-center justify-between gap-4 rounded-xl px-2 py-2.5 transition-colors hover:bg-slate-800/50 focus-visible:bg-slate-800/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 active:bg-slate-800/80"
    >
      <p className="min-w-0 truncate text-base font-medium text-slate-100">{mover.name}</p>
      <div className="flex shrink-0 items-center gap-4 whitespace-nowrap text-right">
        <span className="text-sm text-slate-300">{formatWatchlistPrice(mover.price, mover.currencySymbol)}</span>
        <MovementSignal mover={mover} />
      </div>
    </Link>
  );
}

export interface WatchlistCardProps {
  watchlist: Watchlist;
  livePrices: ReadonlyMap<string, LivePrice>;
  position: Point;
  expanded: boolean;
  locked: boolean;
  direction: ExpansionDirection;
  editing: boolean;
  dragging: boolean;
  editInstructionsId?: string;
  onHoverChange: (hovered: boolean) => void;
  onKeyboardFocusChange: (focused: boolean) => void;
  onToggleLock: () => void;
  onEditPointerDown: (event: PointerEvent<HTMLElement>) => void;
  onEditKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

export default function WatchlistCard({
  watchlist,
  livePrices,
  position,
  expanded,
  locked,
  direction,
  editing,
  dragging,
  editInstructionsId,
  onHoverChange,
  onKeyboardFocusChange,
  onToggleLock,
  onEditPointerDown,
  onEditKeyDown,
}: WatchlistCardProps) {
  const { winners, losers, validPriceCount, hasMissingLivePrices } = rankWatchlistMovers(
    watchlist,
    livePrices,
    MOVERS_PER_DIRECTION,
  );
  const strongestWinner = winners[0];
  const strongestLoser = losers[losers.length - 1];

  return (
    <article
      tabIndex={0}
      aria-label={watchlist.name}
      aria-roledescription={editing ? "movable watchlist" : undefined}
      aria-describedby={editing ? editInstructionsId : undefined}
      draggable={false}
      onDragStart={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        if (editing) onEditPointerDown(event);
      }}
      onClick={(event) => {
        if (editing || (event.target as HTMLElement).closest("button")) return;
        onToggleLock();
      }}
      onKeyDown={(event) => {
        if (editing) {
          onEditKeyDown(event);
          return;
        }
        if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        onToggleLock();
      }}
      onMouseDown={() => onKeyboardFocusChange(false)}
      onFocus={(event) => {
        if ((event.target as HTMLElement).matches(":focus-visible")) onKeyboardFocusChange(true);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onKeyboardFocusChange(false);
      }}
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      style={{ height: WATCHLIST_CARD_SIZE.height, transform: `translate(${position.x}px, ${position.y}px)` }}
      className={`group absolute left-0 top-0 w-20 select-none rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-sky-300 ${
        dragging ? "z-40 cursor-grabbing" : "transition-transform duration-200 ease-out"
      } ${expanded ? "z-30" : dragging ? "" : "z-[5]"} ${
        editing ? `touch-none ${dragging ? "" : "cursor-grab"}` : "cursor-pointer"
      }`}
    >
      <div
        className={`pinned-watchlist-card absolute top-0 h-full overflow-hidden rounded-2xl border bg-slate-900/60 shadow-xl shadow-slate-950/20 backdrop-blur-sm transition-[width,box-shadow,border-color,scale] duration-500 ease-out ${
          direction === "left" ? "right-0" : "left-0"
        } ${expanded ? "w-[30rem]" : "w-20"} ${
          editing
            ? "border-dashed border-sky-300/50 group-hover:border-sky-300/80 group-hover:shadow-sky-900/40"
            : "border-sky-200/10"
        } ${dragging ? "scale-[1.03] border-sky-300 shadow-2xl shadow-sky-950/60" : ""}`}
      >
        <div className={`transition-opacity duration-200 ${expanded ? "opacity-0" : ""} ${direction === "left" ? "absolute inset-y-0 right-0 w-20" : ""}`}>
          <CollapsedFace watchlist={watchlist} winner={strongestWinner} loser={strongestLoser} />
        </div>
        <div
          aria-hidden={!expanded}
          inert={!expanded}
          className={`pinned-watchlist-content absolute inset-y-0 flex w-[30rem] max-w-full flex-col p-4 transition-opacity duration-200 xl:p-5 ${
            direction === "left" ? "right-0" : "left-0"
          } ${expanded ? "opacity-100 delay-200" : "pointer-events-none opacity-0"}`}
        >
          <header className="pinned-watchlist-header mb-5 flex min-w-0 shrink-0 items-center gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <h2 className="min-w-0 truncate text-base font-semibold text-slate-100">{watchlist.name}</h2>
              <Tooltip>
                <TooltipTrigger asChild>
                  <p className="pinned-watchlist-subtitle inline-flex shrink-0 cursor-help items-center gap-1.5 text-sm text-slate-400 transition-colors duration-200 hover:text-slate-200">
                    <History size={15} aria-hidden="true" />
                    <span className="font-medium">{watchlist.trackedChangeDurationTradingDays}</span>
                    <span className="sr-only">
                      {watchlist.trackedChangeDurationTradingDays === 1 ? "trading day" : "trading days"}
                    </span>
                  </p>
                </TooltipTrigger>
                <TooltipContent
                  side="top"
                  showArrow={false}
                  className="max-w-72 border border-sky-200/15 bg-slate-800 text-slate-100 shadow-xl"
                >
                  Tracks changes over {watchlist.trackedChangeDurationTradingDays} trading{" "}
                  {watchlist.trackedChangeDurationTradingDays === 1 ? "day" : "days"}.
                </TooltipContent>
              </Tooltip>
              {hasMissingLivePrices && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label="Some securities are waiting for live prices"
                      className="shrink-0 cursor-help rounded text-amber-300 transition-colors hover:text-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300"
                    >
                      <Info size={16} aria-hidden="true" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent
                    side="top"
                    showArrow={false}
                    className="max-w-72 border border-sky-200/15 bg-slate-800 text-slate-100 shadow-xl"
                  >
                    Some securities are not shown because they have not received a live price update yet.
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
            <button
              type="button"
              aria-label={locked ? `Unlock ${watchlist.name}` : `Lock ${watchlist.name} open`}
              aria-pressed={locked}
              onClick={onToggleLock}
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 ${
                locked
                  ? "bg-sky-400/20 text-sky-300 hover:bg-sky-400/30"
                  : "text-slate-500 hover:bg-slate-800 hover:text-slate-200"
              }`}
            >
              {locked ? <Lock size={17} /> : <Unlock size={17} />}
            </button>
          </header>
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="pinned-watchlist-scroll min-h-0 flex-1">
              {winners.length ? (
                winners.map((mover) => <MoverRow key={mover.securityId} mover={mover} />)
              ) : (
                <p className="px-2 py-2 text-xs text-slate-500">
                  {!watchlist.watchedSecurities.length
                    ? "No securities in this watchlist."
                    : validPriceCount
                      ? "No advancing securities with live prices."
                      : "Waiting for valid live prices."}
                </p>
              )}
            </div>
            <div className="pinned-watchlist-scroll flex min-h-0 flex-1 flex-col justify-end border-t border-slate-700/70">
              <div className="shrink-0">
                {losers.length ? (
                  losers.map((mover) => <MoverRow key={mover.securityId} mover={mover} />)
                ) : validPriceCount > 0 ? (
                  <p className="px-2 py-2 text-xs text-slate-500">No declining securities with live prices.</p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
