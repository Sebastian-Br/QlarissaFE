"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useDeviceProfile, useDisplaySetting } from "@/hooks/useDisplaySetting";
import { useMarketStateHistory } from "@/hooks/useMarketStateHistory";
import {
  describeObservation,
  MARKET_STATE_DAY_MS,
  marketStateLabels,
  marketStateSegments,
  marketStateTones,
  type MarketStateTone,
} from "@/lib/marketState";
import { isValidDisplaySettingValue } from "@/lib/displaySettingsRegistry";
import { DEFAULT_MARKET_STATE_COUNT } from "@/api/exchangeApi";
import { MarketState, type MarketStateObservation } from "@/models/MarketState";

const toneClasses: Record<MarketStateTone, { dot: string; text: string }> = {
  open: { dot: "bg-emerald-400", text: "text-emerald-300" },
  extended: { dot: "bg-amber-400", text: "text-amber-300" },
  closed: { dot: "bg-slate-500", text: "text-slate-400" },
};

const chartStates = [
  MarketState.Regular,
  MarketState.Pre,
  MarketState.PrePre,
  MarketState.Post,
  MarketState.PostPost,
  MarketState.Closed,
];

const stateColors: Record<MarketState, string> = {
  REGULAR: "#34d399",
  PRE: "#38bdf8",
  PREPRE: "#a78bfa",
  POST: "#fbbf24",
  POSTPOST: "#fb7185",
  CLOSED: "#94a3b8",
};

function MarketStateChart({ observations, now, days }: { observations: MarketStateObservation[]; now: number; days: number }) {
  const segments = marketStateSegments(observations, now, days);
  const windowLength = days * MARKET_STATE_DAY_MS;
  const windowStart = now - windowLength;
  const x = (time: number) => ((time - windowStart) / windowLength) * 240;
  const y = (state: MarketState) => chartStates.indexOf(state) * 24 + 12;
  const dayLabel = `${days} ${days === 1 ? "day" : "days"}`;

  if (segments.length === 0) {
    return <p className="text-slate-400">No observations in the last {dayLabel}.</p>;
  }

  return (
    <>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <p className="font-semibold text-slate-100">Market state history</p>
        <span className="text-[10px] uppercase tracking-wider text-slate-400">Last {dayLabel}</span>
      </div>
      <div className="rounded-lg border border-sky-200/10 bg-slate-950/40 px-2 py-2">
        <div className="flex items-stretch gap-2">
          <div aria-hidden className="flex w-[6.5rem] shrink-0 flex-col">
            {chartStates.map((state) => (
              <div key={state} className="flex h-6 items-center gap-1.5 whitespace-nowrap text-[10px] text-slate-300">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: stateColors[state] }} />
                {marketStateLabels[state]}
              </div>
            ))}
          </div>
          <svg aria-hidden="true" viewBox="0 0 240 144" preserveAspectRatio="none" className="h-36 min-w-0 flex-1 overflow-visible">
            {chartStates.map((state) => (
              <line key={state} x1="0" x2="240" y1={y(state)} y2={y(state)} stroke="#7dd3fc" strokeOpacity="0.12" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
            ))}
            {[0, 120, 240].map((position) => (
              <line key={position} x1={position} x2={position} y1="0" y2="144" stroke="#7dd3fc" strokeOpacity="0.08" vectorEffect="non-scaling-stroke" />
            ))}
            {segments.map((segment) => {
              const { observation, previousState } = segment;
              const startX = x(segment.start);
              const stateY = y(observation.state);
              const color = stateColors[observation.state];
              return (
                <g key={observation.id}>
                  <path
                    d={`${previousState ? `M ${startX} ${y(previousState)} L ${startX} ${stateY}` : `M ${startX} ${stateY}`} L ${x(segment.end)} ${stateY}`}
                    fill="none"
                    stroke={color}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                  {segment.observedInWindow && (
                    <circle cx={startX} cy={stateY} r="3" fill={color} stroke="#0f172a" strokeWidth="1.5" vectorEffect="non-scaling-stroke">
                      <title>{describeObservation(observation)}</title>
                    </circle>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
        <div aria-hidden className="ml-[7rem] mt-1 flex justify-between text-[10px] text-slate-500">
          <span>{days}d ago</span><span>{days * 12}h ago</span><span>Now</span>
        </div>
      </div>
      <div className="sr-only">
        <p>Market states over the last {dayLabel}, oldest first.</p>
        {!segments[0].observedInWindow && (
          <p>At the start: {marketStateLabels[segments[0].observation.state]}, based on an earlier observation.</p>
        )}
        <ol>
          {segments.filter((segment) => segment.observedInWindow).map(({ observation }) => (
            <li key={observation.id}>{describeObservation(observation)}</li>
          ))}
        </ol>
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
        Times reflect when states were observed, not when they changed. Lines continue until the next observation.
        {segments[0].start > windowStart && " Earlier history is unavailable."}
        {observations.length >= DEFAULT_MARKET_STATE_COUNT && ` Showing at most the latest ${DEFAULT_MARKET_STATE_COUNT} observations.`}
      </p>
    </>
  );
}

function MarketStateDaysSetting({ days, onChange }: { days: number; onChange: (days: number) => void }) {
  const [draft, setDraft] = useState(String(days));
  const errorId = useId();
  useEffect(() => setDraft(String(days)), [days]);
  const valid = draft.trim() !== "" && isValidDisplaySettingValue("chart.marketState.days", Number(draft));

  return (
    <div className="mb-3">
      <label className="flex items-center justify-between gap-3 text-slate-300">
        Days shown
        <input
          type="number"
          min="1"
          step="1"
          value={draft}
          aria-invalid={!valid}
          aria-describedby={!valid ? errorId : undefined}
          onChange={(event) => {
            const value = event.target.value;
            setDraft(value);
            if (value.trim() !== "" && isValidDisplaySettingValue("chart.marketState.days", Number(value))) {
              onChange(Number(value));
            }
          }}
          className="w-20 rounded-lg border border-sky-200/15 bg-[#061d32] px-2 py-1 text-slate-100 outline-none transition-colors hover:border-sky-300/50 focus:border-sky-400 focus-visible:ring-2 focus-visible:ring-sky-300"
        />
      </label>
      {!valid && <p id={errorId} className="mt-1 text-rose-300">Enter a whole number of at least 1.</p>}
    </div>
  );
}

/**
 * Current market state of an exchange with a hover and keyboard-focus history popover.
 * Times are when the poller observed a state, not the exact moment the exchange changed state.
 */
export function MarketStateTimeline({ shortName }: { shortName: string }) {
  const history = useMarketStateHistory(shortName);
  const profile = useDeviceProfile();
  const [days, setDays] = useDisplaySetting(profile, "chart.marketState.days");
  const panelId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const open = hovered || focused;

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    const keepInViewport = () => {
      panel.style.transform = "";
      const bounds = panel.getBoundingClientRect();
      const offset = Math.max(16 - bounds.left, Math.min(0, window.innerWidth - 16 - bounds.right));
      panel.style.transform = `translateX(${offset}px)`;
    };
    keepInViewport();
    window.addEventListener("resize", keepInViewport);
    return () => window.removeEventListener("resize", keepInViewport);
  }, [open]);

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
      onMouseEnter={() => { setNow(Date.now()); setHovered(true); }}
      onMouseLeave={() => setHovered(false)}
      onFocus={(event) => {
        setNow(Date.now());
        setFocused(event.target !== event.currentTarget.querySelector("button") || event.target.matches(":focus-visible"));
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setHovered(false);
          setFocused(false);
        }
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onPointerDown={() => setFocused(false)}
        className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium transition-all duration-200 hover:bg-white/10 hover:shadow-[0_0_12px_rgba(56,189,248,0.25)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 active:scale-95 ${tone.text}`}
      >
        <span aria-hidden className={`h-2 w-2 rounded-full ${tone.dot} ${history.status === "loading" ? "animate-pulse" : ""}`} />
        {summary}
      </button>
      <div
        ref={panelRef}
        id={panelId}
        role="region"
        aria-label={`Recent market states of ${shortName}`}
        hidden={!open}
        className="absolute left-0 top-full z-20 w-96 max-w-[calc(100vw-2rem)] pt-2 text-xs"
      >
        <div className="rounded-xl border border-white/10 bg-slate-900/95 p-3 shadow-xl backdrop-blur">
          <MarketStateDaysSetting key={profile} days={days} onChange={setDays} />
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
            <MarketStateChart observations={history.observations} now={now} days={days} />
          )}
        </div>
      </div>
    </span>
  );
}
