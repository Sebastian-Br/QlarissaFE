"use client";

import { useId, useState } from "react";
import { useMarketStateHistory } from "@/hooks/useMarketStateHistory";
import {
  formatObservedAt,
  marketStateLabels,
  marketStateTones,
  parseObservedAt,
  type MarketStateTone,
} from "@/lib/marketState";

const toneClasses: Record<MarketStateTone, { dot: string; text: string }> = {
  open: { dot: "bg-emerald-400", text: "text-emerald-300" },
  extended: { dot: "bg-amber-400", text: "text-amber-300" },
  closed: { dot: "bg-slate-500", text: "text-slate-400" },
};

/**
 * Current market state of an exchange with an accessible history popover (hover, keyboard focus, or tap).
 * Times are when the poller observed a state, not the exact moment the exchange changed state.
 */
export function MarketStateTimeline({ shortName }: { shortName: string }) {
  const history = useMarketStateHistory(shortName);
  const panelId = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const open = hovered || focused || pinned;

  if (!shortName) return null;

  const latest = history.status === "ready" ? history.observations[0] : undefined;
  const tone = latest ? toneClasses[marketStateTones[latest.state]] : toneClasses.closed;
  const summary =
    history.status === "loading"
      ? "Market state loading"
      : history.status === "error"
        ? "Market state unavailable"
        : latest
          ? marketStateLabels[latest.state]
          : "No market state data";

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setPinned(false);
          setHovered(false);
        }
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setPinned((value) => !value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium transition-all duration-200 hover:bg-white/10 hover:shadow-[0_0_12px_rgba(56,189,248,0.25)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 active:scale-95 ${tone.text}`}
      >
        <span aria-hidden className={`h-2 w-2 rounded-full ${tone.dot} ${history.status === "loading" ? "animate-pulse" : ""}`} />
        {summary}
      </button>
      <div
        id={panelId}
        role="region"
        aria-label={`Recent market states of ${shortName}`}
        hidden={!open}
        className="absolute left-0 top-full z-20 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-white/10 bg-slate-900/95 p-3 text-xs shadow-xl backdrop-blur"
      >
        {history.status === "loading" && <p className="text-slate-400">Loading…</p>}
        {history.status === "error" && (
          <p className="text-rose-300" role="alert">
            Unable to load the market state history.
          </p>
        )}
        {history.status === "ready" && history.observations.length === 0 && (
          <p className="text-slate-400">No observations recorded yet.</p>
        )}
        {history.status === "ready" && history.observations.length > 0 && (
          <>
            <ol className="space-y-1.5">
              {history.observations.map((observation) => {
                const classes = toneClasses[marketStateTones[observation.state]];
                const observedAt = parseObservedAt(observation.observedAtUtc);
                return (
                  <li key={observation.id} className="flex items-center justify-between gap-3">
                    <span className={`inline-flex items-center gap-1.5 ${classes.text}`}>
                      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${classes.dot}`} />
                      {marketStateLabels[observation.state]}
                    </span>
                    <time dateTime={observedAt.toISOString()} className="text-slate-400">
                      {formatObservedAt(observation.observedAtUtc)}
                    </time>
                  </li>
                );
              })}
            </ol>
            <p className="mt-2 border-t border-white/10 pt-2 text-[11px] leading-snug text-slate-500">
              Newest first. Times show when a state was first observed, not the exact moment the exchange changed state.
            </p>
          </>
        )}
      </div>
    </span>
  );
}
