import { useEffect, useMemo, useState } from "react";
import {
  accessTokenSubject,
  AUTH_CHANGED_EVENT,
} from "@/api/authenticatedFetch";
import { getPinnedWatchlists } from "@/api/watchlistApi";
import type { LivePrice } from "@/lib/livePrices";
import { getPinnedWatchlistSymbols, sortPinnedWatchlists } from "@/lib/pinnedWatchlists";
import type { Watchlist } from "@/models/Watchlist";
import { useLivePriceSubscription } from "./useLivePriceSubscription";

const REFRESH_INTERVAL_MS = 60_000;

function sameWatchlists(left: Watchlist[], right: Watchlist[]): boolean {
  if (left.length !== right.length) return false;
  return left.every((watchlist, index) => {
    const other = right[index];
    return (
      watchlist.id === other.id &&
      watchlist.name === other.name &&
      watchlist.trackedChangeDurationTradingDays === other.trackedChangeDurationTradingDays &&
      watchlist.watchedSecurities.length === other.watchedSecurities.length &&
      watchlist.watchedSecurities.every((security, securityIndex) => {
        const otherSecurity = other.watchedSecurities[securityIndex];
        return (
          security.securityId === otherSecurity.securityId &&
          security.name === otherSecurity.name &&
          security.symbol === otherSecurity.symbol &&
          security.currencySymbol === otherSecurity.currencySymbol &&
          security.previousClosePrice === otherSecurity.previousClosePrice
        );
      })
    );
  });
}

export interface PinnedWatchlistsState {
  watchlists: Watchlist[];
  livePrices: ReadonlyMap<string, LivePrice>;
  loaded: boolean;
  loadError: boolean;
  priceConnectionError: boolean;
}

/** Loads the pinned watchlists of the signed-in account and keeps their live prices subscribed. */
export function usePinnedWatchlists(): PinnedWatchlistsState {
  const [watchlists, setWatchlists] = useState<Watchlist[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const symbols = useMemo(() => getPinnedWatchlistSymbols(watchlists), [watchlists]);

  useEffect(() => {
    let active = true;
    let requestId = 0;
    let requestController: AbortController | null = null;
    let activeSubject = accessTokenSubject(localStorage.getItem("jwt") ?? "");
    const refresh = async () => {
      requestController?.abort();
      const currentRequestId = ++requestId;
      const controller = new AbortController();
      requestController = controller;
      const expectedSubject = accessTokenSubject(localStorage.getItem("jwt") ?? "");
      try {
        const nextWatchlists = sortPinnedWatchlists(
          await getPinnedWatchlists(controller.signal, expectedSubject ?? undefined),
        );
        if (!active || currentRequestId !== requestId) return;
        setWatchlists((current) =>
          sameWatchlists(current, nextWatchlists) ? current : nextWatchlists,
        );
        setLoaded(true);
        setLoadError(false);
      } catch (error) {
        if (
          !active ||
          currentRequestId !== requestId ||
          (error instanceof DOMException && error.name === "AbortError")
        )
          return;
        setLoadError(true);
        console.warn("Unable to refresh pinned watchlists.", error);
      } finally {
        if (currentRequestId === requestId) requestController = null;
      }
    };

    const handleAuthChanged = () => {
      const nextSubject = accessTokenSubject(localStorage.getItem("jwt") ?? "");
      if (nextSubject === activeSubject) return;
      activeSubject = nextSubject;
      requestController?.abort();
      setWatchlists([]);
      setLoaded(false);
      setLoadError(false);
      void refresh();
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === "jwt") handleAuthChanged();
    };

    void refresh();
    const timer = window.setInterval(() => void refresh(), REFRESH_INTERVAL_MS);
    window.addEventListener(AUTH_CHANGED_EVENT, handleAuthChanged);
    window.addEventListener("storage", handleStorage);
    return () => {
      active = false;
      requestController?.abort();
      window.clearInterval(timer);
      window.removeEventListener(AUTH_CHANGED_EVENT, handleAuthChanged);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const { livePrices, connectionError: priceConnectionError } = useLivePriceSubscription(symbols);

  return { watchlists, livePrices, loaded, loadError, priceConnectionError };
}
