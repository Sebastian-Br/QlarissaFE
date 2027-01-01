import { useEffect, useRef, useState } from "react";
import {
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
  type HubConnection,
} from "@microsoft/signalr";
import { getAccessTokenForSignalR } from "@/api/authenticatedFetch";
import type { LivePrice } from "@/lib/livePrices";

const CONNECTION_RETRY_MS = 5_000;

export interface LivePriceSubscriptionState {
  /** The latest valid (finite, positive) live price per normalized (trimmed, upper-case) symbol. */
  livePrices: ReadonlyMap<string, LivePrice>;
  connectionError: boolean;
}

const EMPTY_PRICES: ReadonlyMap<string, LivePrice> = new Map();

/**
 * Subscribes to live prices of several symbols over the live-price hub while enabled. Symbols are expected normalized
 * (trimmed, upper-case); changes to the list are reconciled on the open connection (unsubscribing removed symbols).
 * Disabling stops the connection and drops all prices.
 */
export function useLivePriceSubscription(symbols: readonly string[], enabled = true): LivePriceSubscriptionState {
  const [livePrices, setLivePrices] = useState<ReadonlyMap<string, LivePrice>>(EMPTY_PRICES);
  const [connectionError, setConnectionError] = useState(false);
  const desiredSymbolsRef = useRef<readonly string[]>(symbols);
  const reconcileRef = useRef<(() => void) | null>(null);
  const symbolsKey = symbols.join("\u0000");

  useEffect(() => {
    desiredSymbolsRef.current = symbols;
    reconcileRef.current?.();
    const wanted = new Set(symbols);
    setLivePrices((current) => {
      const retained = new Map([...current].filter(([symbol]) => wanted.has(symbol)));
      return retained.size === current.size ? current : retained;
    });
    // symbolsKey identifies the list's content; a new array with the same symbols needs no reconcile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolsKey]);

  useEffect(() => {
    if (!enabled) {
      setLivePrices(EMPTY_PRICES);
      setConnectionError(false);
      return;
    }

    let active = true;
    let connection: HubConnection | null = null;
    const subscribedSymbols = new Set<string>();
    let reconcileQueue = Promise.resolve();

    const applyUpdates = (updates: LivePrice[]) => {
      if (!active) return;
      const wanted = new Set(desiredSymbolsRef.current);
      setLivePrices((current) => {
        const next = new Map(current);
        for (const update of updates) {
          const symbol = update.symbol?.trim().toUpperCase();
          if (symbol && wanted.has(symbol) && Number.isFinite(update.price) && update.price > 0)
            next.set(symbol, update);
        }
        return next;
      });
      setConnectionError(false);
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
        setConnectionError(true);
        console.warn("Unable to update live price subscriptions.", error);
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
    connection.onreconnecting(() => setConnectionError(true));
    const currentConnection = connection;
    let startPromise: Promise<void> | null = null;
    let startTimer: number;
    const startConnection = () => {
      if (!active) return;
      startPromise = currentConnection.start();
      void startPromise.then(reconcile).catch((error: unknown) => {
        if (!active) return;
        setConnectionError(true);
        console.warn("Unable to connect to live prices.", error);
        startTimer = window.setTimeout(startConnection, CONNECTION_RETRY_MS);
      });
    };
    currentConnection.onclose(() => {
      if (!active) return;
      setConnectionError(true);
      startTimer = window.setTimeout(startConnection, CONNECTION_RETRY_MS);
    });
    // Deferred so a development remount cleans up before any negotiation request is sent.
    startTimer = window.setTimeout(startConnection, 0);

    return () => {
      active = false;
      window.clearTimeout(startTimer);
      reconcileRef.current = null;
      currentConnection.off("PriceSnapshot", receivePrices);
      currentConnection.off("PriceBatch", receivePrices);
      if (startPromise) {
        void startPromise.catch(() => undefined).then(async () => {
          // Stopping the connection ends all of its subscriptions on the hub.
          await currentConnection.stop();
        }).catch((error: unknown) => console.warn("Unable to stop live prices.", error));
      }
    };
  }, [enabled]);

  return { livePrices, connectionError };
}
