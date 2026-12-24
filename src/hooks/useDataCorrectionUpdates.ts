"use client";

import { useCallback, useEffect, useState } from "react";
import { AUTH_CHANGED_EVENT } from "@/api/authenticatedFetch";
import { getCorrectionUpdateSummary } from "@/api/dataCorrectionApi";
import type { CorrectionUpdateSummary } from "@/models/DataCorrection";

/** How often the update summary is polled while the page is open. */
export const DATA_CORRECTION_UPDATES_POLL_MS = 60_000;

const REFRESH_EVENT = "qlarissa:data-correction-updates-refresh";

/** Asks every mounted update indicator to reload the summary now, e.g. after a request was marked as seen. */
export function requestDataCorrectionUpdatesRefresh() {
  window.dispatchEvent(new Event(REFRESH_EVENT));
}

export interface DataCorrectionUpdates extends CorrectionUpdateSummary {
  /** Reloads the summary now, for example after the user viewed a request. */
  refresh: () => void;
}

const noUpdates: CorrectionUpdateSummary = {
  notificationCount: 0,
  updatedOwnRequestCount: 0,
  updatedOwnRequestIds: [],
  unseenPendingRequestCount: 0,
  unseenPendingRequestIds: [],
};

/**
 * Polls the user's data correction update summary about every minute, when the window regains focus, and when the
 * signed-in account changes. A failed poll keeps the last known state; the next poll tries again.
 */
export function useDataCorrectionUpdates(): DataCorrectionUpdates {
  const [summary, setSummary] = useState(noUpdates);
  const [refreshToken, setRefreshToken] = useState(0);
  const refresh = useCallback(() => setRefreshToken((token) => token + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    getCorrectionUpdateSummary(controller.signal)
      .then((loaded) => setSummary({ ...noUpdates, ...loaded }))
      .catch(() => {
        // Keep the last known state; the badge is a hint, not critical information.
      });
    return () => controller.abort();
  }, [refreshToken]);

  useEffect(() => {
    const interval = window.setInterval(refresh, DATA_CORRECTION_UPDATES_POLL_MS);
    window.addEventListener("focus", refresh);
    window.addEventListener(AUTH_CHANGED_EVENT, refresh);
    window.addEventListener(REFRESH_EVENT, refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(AUTH_CHANGED_EVENT, refresh);
      window.removeEventListener(REFRESH_EVENT, refresh);
    };
  }, [refresh]);

  return { ...summary, refresh };
}
