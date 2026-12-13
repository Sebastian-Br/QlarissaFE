import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import {
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
  type HubConnection,
} from "@microsoft/signalr";
import { dateOnlyFromTimestamp, type LivePrice } from "@/lib/livePrices";
import { mergeLiveUpdate } from "@/lib/liveSeries";
import type { ChartPricePoint, SeriesMode } from "@/lib/totalReturn";
import type { Security } from "@/models/Security";
import { getAccessTokenForSignalR } from "@/api/authenticatedFetch";

const UNAVAILABLE_AFTER_MS = 30_000;

export function useLivePrices({
  security,
  securityId,
  setGraphHistory,
  seriesMode,
}: {
  security: Security | null;
  securityId: number;
  setGraphHistory: Dispatch<SetStateAction<ChartPricePoint[]>>;
  seriesMode: SeriesMode;
}) {
  const [livePrice, setLivePrice] = useState<number | null>(null);
  const [liveTimestamp, setLiveTimestamp] = useState<string | null>(null);
  const [liveUpdatesUnavailable, setLiveUpdatesUnavailable] = useState(false);
  const unavailableTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestLiveUpdateRef = useRef<LivePrice | null>(null);
  const symbol = security?.symbol;
  const seriesModeRef = useRef(seriesMode);
  useEffect(() => {
    seriesModeRef.current = seriesMode;
  }, [seriesMode]);

  useEffect(() => {
    setLivePrice(null);
    setLiveTimestamp(null);
    latestLiveUpdateRef.current = null;
  }, [securityId]);

  useEffect(() => {
    if (!symbol) return;

    const symbols = [symbol];
    const normalizedSymbol = symbol.toUpperCase();
    let disposed = false;
    let connection: HubConnection | null = null;
    setLiveUpdatesUnavailable(false);

    const startUnavailableTimer = () => {
      if (unavailableTimerRef.current) clearTimeout(unavailableTimerRef.current);
      unavailableTimerRef.current = setTimeout(() => {
        if (!disposed) setLiveUpdatesUnavailable(true);
      }, UNAVAILABLE_AFTER_MS);
    };

    const applyLivePrice = (update: LivePrice) => {
      if (
        disposed ||
        update.symbol.toUpperCase() !== normalizedSymbol ||
        !Number.isFinite(update.price)
      ) {
        return;
      }

      const date = dateOnlyFromTimestamp(update.timestamp);
      if (!date) return;

      latestLiveUpdateRef.current = update;
      setLivePrice(update.price);
      setLiveTimestamp(update.timestamp);
      setLiveUpdatesUnavailable(false);
      startUnavailableTimer();
      setGraphHistory((history) =>
        mergeLiveUpdate(history, seriesModeRef.current, update, date),
      );
    };

    const handleSnapshot = (updates: LivePrice[]) => {
      updates.forEach(applyLivePrice);
    };
    const handleBatch = (updates: LivePrice[]) => {
      const update = updates.find(
        (item) => item.symbol.toUpperCase() === normalizedSymbol,
      );
      if (update) applyLivePrice(update);
    };
    const reportConnectionError = (action: string, cause: unknown) => {
      if (disposed) return;
      setLiveUpdatesUnavailable(true);
      console.warn(`Live-price ${action} failed.`, cause);
    };
    const subscribe = async () => {
      if (disposed || connection?.state !== HubConnectionState.Connected) return;
      const snapshot = await connection.invoke<LivePrice[] | null>(
        "Subscribe",
        symbols,
      );
      if (snapshot) handleSnapshot(snapshot);
    };

    startUnavailableTimer();
    connection = new HubConnectionBuilder()
      .withUrl(`${process.env.NEXT_PUBLIC_API_BASE_URL}/hubs/live-prices`, {
        accessTokenFactory: getAccessTokenForSignalR,
      })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();
    connection.on("PriceSnapshot", handleSnapshot);
    connection.on("PriceBatch", handleBatch);
    connection.onreconnected(() => {
      void subscribe().catch((cause) =>
        reportConnectionError("resubscription", cause),
      );
    });
    connection.onreconnecting((cause) => {
      if (cause) reportConnectionError("reconnection", cause);
      else if (!disposed) setLiveUpdatesUnavailable(true);
    });
    connection.onclose((cause) => {
      if (cause) reportConnectionError("connection", cause);
      else if (!disposed) setLiveUpdatesUnavailable(true);
    });
    // Deferred so a development remount cleans up before any negotiation request is sent.
    const startTimer = setTimeout(() => {
      void (async () => {
        try {
          await connection?.start();
          await subscribe();
        } catch (cause) {
          reportConnectionError("connection", cause);
        }
      })();
    }, 0);

    return () => {
      disposed = true;
      clearTimeout(startTimer);
      if (unavailableTimerRef.current) clearTimeout(unavailableTimerRef.current);
      connection?.off("PriceSnapshot", handleSnapshot);
      connection?.off("PriceBatch", handleBatch);
      void (async () => {
        try {
          if (connection?.state === HubConnectionState.Connected) {
            await connection.invoke("Unsubscribe", symbols);
          }
        } catch (cause) {
          console.warn("Live-price unsubscription failed.", cause);
        } finally {
          try {
            await connection?.stop();
          } catch (cause) {
            console.warn("Live-price connection cleanup failed.", cause);
          }
        }
      })();
    };
  }, [symbol, setGraphHistory]);

  return { livePrice, liveTimestamp, liveUpdatesUnavailable, latestLiveUpdateRef };
}
