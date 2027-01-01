import type { WatchlistMinimal } from "@/models/WatchlistMinimal";
import type { Watchlist } from "@/models/Watchlist";
import { authenticatedFetch } from "./authenticatedFetch";
import { readApiFailure } from "./problemDetails";
import { sharedRequest } from "./sharedRequest";

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

/** An unsuccessful watchlist request, carrying the server's message (ProblemDetails detail) and HTTP status. */
export class WatchlistRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "WatchlistRequestError";
  }
}

async function ensureOk(response: Response, fallbackMessage: string): Promise<void> {
  if (response.ok) return;
  const failure = await readApiFailure(response);
  throw new WatchlistRequestError(failure.message ?? fallbackMessage, response.status);
}

/** All of the user's watchlists including their watched securities and previous close prices. */
export async function getAllWatchlists(signal?: AbortSignal): Promise<Watchlist[]> {
  const response = await authenticatedFetch(`${BASE_URL}/api/Watchlist/GetAllWatchlists`, {
    signal,
    headers: { accept: "application/json" },
  });
  await ensureOk(response, "Unable to load watchlists.");
  return response.json();
}

export async function removeWatchlist(watchlistId: number): Promise<void> {
  const response = await authenticatedFetch(
    `${BASE_URL}/api/Watchlist/RemoveWatchlist?watchlistId=${encodeURIComponent(watchlistId)}`,
    { method: "DELETE" },
  );
  await ensureOk(response, "Unable to delete watchlist.");
}

export function getWatchlistsMinimal(signal?: AbortSignal): Promise<WatchlistMinimal[]> {
  return sharedRequest(
    "watchlists-minimal",
    async () => {
      const response = await authenticatedFetch(`${BASE_URL}/api/Watchlist/GetWatchlistsMinimal`, {
        headers: {
          accept: "application/json",
        },
      });

      if (!response.ok) throw new Error("Unable to load watchlists.");

      return response.json() as Promise<WatchlistMinimal[]>;
    },
    signal,
  );
}

export async function getPinnedWatchlists(
  signal?: AbortSignal,
  expectedSubject?: string,
): Promise<Watchlist[]> {
  const response = await authenticatedFetch(
    `${BASE_URL}/api/Watchlist/GetPinnedWatchlists`,
    {
      signal,
      headers: {
        accept: "application/json",
      },
    },
    expectedSubject,
  );

  if (!response.ok) throw new Error("Unable to load pinned watchlists.");

  return response.json();
}

export async function updateWatchlist(watchlist: WatchlistMinimal): Promise<WatchlistMinimal> {
  const response = await authenticatedFetch(`${BASE_URL}/api/Watchlist/UpdateWatchlist`, {
    method: "PUT",
    headers: {
      accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(watchlist),
  });

  await ensureOk(response, "Unable to update watchlist.");

  return response.json();
}

export async function addWatchlist(watchlist: WatchlistMinimal): Promise<WatchlistMinimal> {
  const response = await authenticatedFetch(`${BASE_URL}/api/Watchlist/AddWatchlist`, {
    method: "POST",
    headers: {
      accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(watchlist),
  });

  await ensureOk(response, "Unable to create watchlist.");

  return response.json();
}

export function getWatchlistIdsForSecurity(
  securityId: number,
  signal?: AbortSignal,
): Promise<number[]> {
  return sharedRequest(
    `watchlist-ids:${securityId}`,
    async () => {
      const response = await authenticatedFetch(
        `${BASE_URL}/api/Watchlist/GetWatchlistIdsForSecurity?securityId=${encodeURIComponent(securityId)}`,
        {
          headers: {
            accept: "application/json",
          },
        },
      );

      if (!response.ok) throw new Error("Unable to load watchlist membership.");

      return response.json() as Promise<number[]>;
    },
    signal,
  );
}

export async function watchSecurity(watchlistId: number, securityId: number): Promise<void> {
  const response = await authenticatedFetch(
    `${BASE_URL}/api/Watchlist/WatchSecurity?watchlistId=${encodeURIComponent(watchlistId)}&securityId=${encodeURIComponent(securityId)}`,
    {
      method: "POST",
      headers: {
      },
    },
  );

  await ensureOk(response, "Unable to add security to watchlist.");
}

export async function unwatchSecurity(watchlistId: number, securityId: number): Promise<void> {
  const response = await authenticatedFetch(
    `${BASE_URL}/api/Watchlist/UnwatchSecurity?watchlistId=${encodeURIComponent(watchlistId)}&securityId=${encodeURIComponent(securityId)}`,
    {
      method: "DELETE",
      headers: {
      },
    },
  );

  await ensureOk(response, "Unable to remove security from watchlist.");
}
