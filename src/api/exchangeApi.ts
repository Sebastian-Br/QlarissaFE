import type { MarketStateObservation } from "@/models/MarketState";
import { parseMarketStateHistory } from "@/lib/marketState";
import { authenticatedFetch } from "./authenticatedFetch";
import { sharedRequest } from "./sharedRequest";

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

export const DEFAULT_MARKET_STATE_COUNT = 10;

/** Latest observed market states of an exchange, newest first. */
export function getMarketStateHistory(
  shortName: string,
  count: number = DEFAULT_MARKET_STATE_COUNT,
  signal?: AbortSignal,
): Promise<MarketStateObservation[]> {
  const query = new URLSearchParams({ shortName, count: String(count) });
  return sharedRequest(
    `marketStates:${query}`,
    async () => {
      const response = await authenticatedFetch(
        `${BASE_URL}/api/Exchange/GetMarketStateHistory?${query}`,
        { headers: { accept: "application/json" } },
      );
      if (!response.ok) throw new Error("Unable to load market state history.");
      return parseMarketStateHistory(await response.json());
    },
    signal,
  );
}
