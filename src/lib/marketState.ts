import { MarketState, type MarketStateObservation } from "@/models/MarketState";

export const marketStateLabels: Record<MarketState, string> = {
  PREPRE: "Pre-pre-market",
  PRE: "Pre-market",
  REGULAR: "Open",
  POST: "After hours",
  POSTPOST: "Late after hours",
  CLOSED: "Closed",
};

export type MarketStateTone = "open" | "extended" | "closed";

export const marketStateTones: Record<MarketState, MarketStateTone> = {
  PREPRE: "extended",
  PRE: "extended",
  REGULAR: "open",
  POST: "extended",
  POSTPOST: "extended",
  CLOSED: "closed",
};

const knownStates = new Set<string>(Object.values(MarketState));

/** Validates the payload strictly: malformed data is an error, never silently dropped or defaulted. */
export function parseMarketStateHistory(payload: unknown): MarketStateObservation[] {
  if (!Array.isArray(payload)) throw new Error("Unexpected market state response.");
  return payload.map((item) => {
    const entry = item as Partial<MarketStateObservation> | null;
    if (
      !entry ||
      typeof entry.id !== "number" ||
      typeof entry.state !== "string" ||
      !knownStates.has(entry.state) ||
      typeof entry.observedAtUtc !== "string" ||
      Number.isNaN(Date.parse(entry.observedAtUtc))
    ) {
      throw new Error("Unexpected market state response.");
    }
    return entry as MarketStateObservation;
  });
}

const observedFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

/** Backend timestamps are UTC; the offset-less form is normalized so it is never read as local time. */
export function parseObservedAt(value: string): Date {
  return new Date(/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}Z`);
}

export function formatObservedAt(value: string): string {
  return observedFormatter.format(parseObservedAt(value));
}

export function describeObservation(observation: MarketStateObservation): string {
  return `${marketStateLabels[observation.state]}, first observed ${formatObservedAt(observation.observedAtUtc)}`;
}

export const MARKET_STATE_DAY_MS = 24 * 60 * 60 * 1000;

export function marketStateSegments(observations: MarketStateObservation[], now: number, days: number) {
  const start = now - days * MARKET_STATE_DAY_MS;
  const ordered = observations
    .map((observation) => ({ observation, time: parseObservedAt(observation.observedAtUtc).getTime() }))
    .filter(({ time }) => time <= now)
    .sort((a, b) => a.time - b.time);
  const preceding = ordered.filter(({ time }) => time < start).at(-1);
  const visible = ordered.filter(({ time }) => time >= start);
  const entries = preceding ? [preceding, ...visible] : visible;

  return entries.map(({ observation, time }, index) => ({
    observation,
    start: Math.max(start, time),
    end: entries[index + 1]?.time ?? now,
    previousState: index > 0 ? entries[index - 1].observation.state : undefined,
    observedInWindow: time >= start,
  }));
}
