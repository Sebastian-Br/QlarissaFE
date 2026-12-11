import { useEffect, useMemo, useRef, useState } from "react";
import {
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
  type HubConnection,
} from "@microsoft/signalr";
import {
  accessTokenSubject,
  AUTH_CHANGED_EVENT,
  getAccessTokenForSignalR,
} from "@/api/authenticatedFetch";
import { getPinnedWatchlists } from "@/api/watchlistApi";
import type { LivePrice } from "@/lib/livePrices";
import { getPinnedWatchlistSymbols, sortPinnedWatchlists } from "@/lib/pinnedWatchlists";
import type { Watchlist } from "@/models/Watchlist";

const REFRESH_INTERVAL_MS = 60_000;
const CONNECTION_RETRY_MS = 5_000;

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
  const [livePrices, setLivePrices] = useState<Map<string, LivePrice>>(() => new Map());
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [priceConnectionError, setPriceConnectionError] = useState(false);
  const desiredSymbolsRef = useRef<string[]>([]);
  const reconcileRef = useRef<(() => void) | null>(null);
  const symbols = useMemo(() => getPinnedWatchlistSymbols(watchlists), [watchlists]);
  const symbolsKey = symbols.join("\u0000");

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
      setLivePrices(new Map());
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

  useEffect(() => {
    desiredSymbolsRef.current = symbols;
    reconcileRef.current?.();
    const wanted = new Set(symbols);
    setLivePrices((current) => {
      const retained = new Map([...current].filter(([symbol]) => wanted.has(symbol)));
      return retained.size === current.size ? current : retained;
    });
  }, [symbolsKey, symbols]);

  useEffect(() => {
    let active = true;
    let connection: HubConnection | null = null;
    const subscribedSymbols = new Set<string>();
    let reconcileQueue = Promise.resolve();

    const applyUpdates = (updates: LivePrice[]) => {
      if (!active) return;
      setLivePrices((current) => {
        const next = new Map(current);
        for (const update of updates) {
          const symbol = update.symbol?.trim().toUpperCase();
          if (symbol && Number.isFinite(update.price) && update.price > 0)
            next.set(symbol, update);
        }
        return next;
      });
      setPriceConnectionError(false);
    };

    const reconcile = () => {
      reconcileQueue = reconcileQueue.then(async () => {
        if (!active || connection?.state !== HubConnectionState.Connected) return;
        const wanted = new Set(desiredSymbolsRef.current);
        const removed = [...subscribedSymbols].filter((symbol) => !wanted.has(symbol));
        if (removed.length) {
          await connection.invoke("Unsubscribe", removed);
          removed.forEach((symbol) => subscribedSymbols.delete(symbol));
        }

        const added = [...wanted].filter((symbol) => !subscribedSymbols.has(symbol));
        if (added.length) {
          const snapshot = await connection.invoke<LivePrice[] | null>("Subscribe", added);
          added.forEach((symbol) => subscribedSymbols.add(symbol));
          if (snapshot) applyUpdates(snapshot);
        }
      }).catch((error: unknown) => {
        if (!active) return;
        setPriceConnectionError(true);
        console.warn("Unable to update live watchlist subscriptions.", error);
      });
    };
    reconcileRef.current = reconcile;

    const receivePrices = (updates: LivePrice[]) => applyUpdates(updates);
    connection = new HubConnectionBuilder()
      .withUrl(`${process.env.NEXT_PUBLIC_API_BASE_URL}/hubs/live-prices`, {
        accessTokenFactory: getAccessTokenForSignalR,
      })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();
    connection.on("PriceSnapshot", receivePrices);
    connection.on("PriceBatch", receivePrices);
    connection.onreconnected(() => {
      subscribedSymbols.clear();
      reconcile();
    });
    connection.onreconnecting(() => setPriceConnectionError(true));
    const currentConnection = connection;
    let startPromise: Promise<void> | null = null;
    let startTimer: number;
    const startConnection = () => {
      if (!active) return;
      startPromise = currentConnection.start();
      void startPromise.then(reconcile).catch((error: unknown) => {
        if (!active) return;
        setPriceConnectionError(true);
        console.warn("Unable to connect to live watchlist prices.", error);
        startTimer = window.setTimeout(startConnection, CONNECTION_RETRY_MS);
      });
    };
    currentConnection.onclose(() => {
      if (!active) return;
      setPriceConnectionError(true);
      startTimer = window.setTimeout(startConnection, CONNECTION_RETRY_MS);
    });
    startTimer = window.setTimeout(startConnection, 0);

    return () => {
      active = false;
      window.clearTimeout(startTimer);
      reconcileRef.current = null;
      currentConnection.off("PriceSnapshot", receivePrices);
      currentConnection.off("PriceBatch", receivePrices);
      if (startPromise) {
        void startPromise.catch(() => undefined).then(() => currentConnection.stop())
          .catch((error: unknown) => console.warn("Unable to stop live watchlist prices.", error));
      }
    };
  }, []);

  return { watchlists, livePrices, loaded, loadError, priceConnectionError };
}
