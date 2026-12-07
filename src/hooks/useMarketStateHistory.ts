"use client";

import { useEffect, useState } from "react";
import { getMarketStateHistory } from "@/api/exchangeApi";
import type { MarketStateObservation } from "@/models/MarketState";

export type MarketStateHistoryState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; observations: MarketStateObservation[] };

export function useMarketStateHistory(shortName: string): MarketStateHistoryState {
  const [result, setResult] = useState<{ key: string; state: MarketStateHistoryState } | null>(null);

  useEffect(() => {
    if (!shortName) return;
    const controller = new AbortController();
    getMarketStateHistory(shortName, undefined, controller.signal).then(
      (observations) => setResult({ key: shortName, state: { status: "ready", observations } }),
      (error) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setResult({ key: shortName, state: { status: "error" } });
      },
    );
    return () => controller.abort();
  }, [shortName]);

  return result?.key === shortName ? result.state : { status: "loading" };
}
