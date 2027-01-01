import type { LivePrice } from "./livePrices";
import type { Watchlist } from "@/models/Watchlist";
import type { WatchlistMinimal } from "@/models/WatchlistMinimal";

export type WatchlistKind = "primary" | "secondary" | "default";

export const WATCHLIST_KINDS: readonly WatchlistKind[] = ["primary", "secondary", "default"];

export function watchlistKind(watchlist: Pick<WatchlistMinimal, "isPrimary" | "isSecondary">): WatchlistKind {
  if (watchlist.isPrimary) return "primary";
  if (watchlist.isSecondary) return "secondary";
  return "default";
}

export function watchlistKindLabel(kind: WatchlistKind): string {
  if (kind === "primary") return "Primary";
  if (kind === "secondary") return "Secondary";
  return "Default";
}

/** The primary/secondary flags for a kind. */
export function watchlistKindFlags(kind: WatchlistKind): { isPrimary: boolean; isSecondary: boolean } {
  return { isPrimary: kind === "primary", isSecondary: kind === "secondary" };
}

function kindRank(watchlist: WatchlistMinimal): number {
  if (watchlist.isPrimary) return 0;
  if (watchlist.isSecondary) return 1;
  return 2;
}

/** Tab order: pinned watchlists first; within each group the primary, then the secondary, then the others by name. */
export function orderWatchlistTabs<T extends WatchlistMinimal>(watchlists: readonly T[]): T[] {
  return [...watchlists].sort((left, right) =>
    Number(right.isPinned) - Number(left.isPinned)
    || kindRank(left) - kindRank(right)
    || left.name.localeCompare(right.name, undefined, { sensitivity: "base" })
    || left.id - right.id);
}

/** A positive integer watchlist id from a route parameter, or null. */
export function parseWatchlistId(value: string | undefined): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/**
 * The other watchlist that already holds the given kind (only one primary and one secondary are allowed), or null when the
 * kind is free for the watchlist (the default kind is always free).
 */
export function watchlistHoldingKind(
  watchlists: readonly WatchlistMinimal[],
  kind: WatchlistKind,
  exceptId: number | null,
): WatchlistMinimal | null {
  if (kind === "default") return null;
  return watchlists.find((watchlist) => watchlist.id !== exceptId && watchlistKind(watchlist) === kind) ?? null;
}

export interface WatchlistEditValues {
  name: string;
  trackedDaysText: string;
}

export type WatchlistEditValidation =
  | { ok: true; name: string; trackedDays: number }
  | { ok: false; nameError?: string; trackedDaysError?: string };

/** Validates a rename and tracked-period edit like the server does (non-empty trimmed name, whole number of at least 1). */
export function validateWatchlistEdit(values: WatchlistEditValues): WatchlistEditValidation {
  const name = values.name.trim();
  const daysText = values.trackedDaysText.trim();
  const trackedDays = /^\d+$/.test(daysText) ? Number(daysText) : Number.NaN;
  const nameError = name ? undefined : "Enter a name for the watchlist.";
  const trackedDaysError = Number.isSafeInteger(trackedDays) && trackedDays >= 1
    ? undefined
    : "Enter a whole number of at least 1 trading day.";
  if (nameError || trackedDaysError) return { ok: false, nameError, trackedDaysError };
  return { ok: true, name, trackedDays };
}

export function normalizeSymbol(symbol: string): string {
  return symbol.trim().toUpperCase();
}

/** The watched symbols of a watchlist, normalized and without duplicates, for the live-price subscription. */
export function watchlistSymbols(watchlist: Watchlist | null): string[] {
  if (!watchlist) return [];
  return [...new Set(watchlist.watchedSecurities.map((security) => normalizeSymbol(security.symbol)).filter(Boolean))];
}

/**
 * The change in percent from the reference close to the live price, computed like the dashboard watchlist cards; null
 * unless both prices are finite and positive.
 */
export function liveChangePercent(referenceClose: number, livePrice: number | undefined): number | null {
  if (livePrice === undefined || !Number.isFinite(livePrice) || livePrice <= 0) return null;
  if (!Number.isFinite(referenceClose) || referenceClose <= 0) return null;
  return ((livePrice - referenceClose) / referenceClose) * 100;
}

/**
 * A change in percent with its direction as text: "+1.25%" for a rise, "−0.07%" (minus sign) for a fall, "0.00%" when
 * it rounds to no change. Table cells read this, so the direction must not depend on colour or an arrow alone.
 */
export function formatSignedPercent(change: number): string {
  const rounded = change.toFixed(2);
  if (Number(rounded) === 0) return "0.00%";
  return change > 0 ? `+${rounded}%` : `\u2212${Math.abs(change).toFixed(2)}%`;
}

export interface WatchlistRow {
  securityId: number;
  name: string;
  symbol: string;
  currencySymbol?: string;
  referenceClose: number;
  livePrice: number | null;
  change: number | null;
}

export function watchlistRows(watchlist: Watchlist, livePrices: ReadonlyMap<string, LivePrice>): WatchlistRow[] {
  return watchlist.watchedSecurities.map((security) => {
    const livePrice = livePrices.get(normalizeSymbol(security.symbol))?.price;
    const change = liveChangePercent(security.previousClosePrice, livePrice);
    return {
      securityId: security.securityId,
      name: security.name,
      symbol: security.symbol,
      currencySymbol: security.currencySymbol,
      referenceClose: security.previousClosePrice,
      livePrice: change === null ? null : livePrice ?? null,
      change,
    };
  });
}

export type WatchlistRowSort = "name" | "riseFirst" | "fallFirst";

/** Sorts rows by name, or by change (rows without a change last, then by name). */
export function sortWatchlistRows(rows: readonly WatchlistRow[], sort: WatchlistRowSort): WatchlistRow[] {
  const byName = (left: WatchlistRow, right: WatchlistRow) =>
    left.name.localeCompare(right.name, undefined, { sensitivity: "base" }) || left.securityId - right.securityId;
  if (sort === "name") return [...rows].sort(byName);
  const direction = sort === "riseFirst" ? -1 : 1;
  return [...rows].sort((left, right) => {
    if (left.change === null || right.change === null) {
      if (left.change === right.change) return byName(left, right);
      return left.change === null ? 1 : -1;
    }
    return direction * (left.change - right.change) || byName(left, right);
  });
}

export function nextWatchlistRowSort(sort: WatchlistRowSort): WatchlistRowSort {
  if (sort === "name") return "riseFirst";
  if (sort === "riseFirst") return "fallFirst";
  return "name";
}

