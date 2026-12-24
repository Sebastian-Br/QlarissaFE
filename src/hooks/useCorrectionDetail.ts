"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DataCorrectionApiError,
  getCorrectionActivityStamp,
  getCorrectionRequest,
  markCorrectionRequestSeen,
} from "@/api/dataCorrectionApi";
import { requestDataCorrectionUpdatesRefresh } from "@/hooks/useDataCorrectionUpdates";
import type { CorrectionRequestDetail } from "@/models/DataCorrection";

/** How often the request's activity stamp is checked while the page is open. */
export const CORRECTION_ACTIVITY_POLL_MS = 20_000;

export interface CorrectionDetailLoadError {
  status: number | null;
  message: string;
}

export interface CorrectionActionNotice {
  tone: "success" | "warning" | "error";
  message: string;
}

export interface CorrectionDetailState {
  detail: CorrectionRequestDetail | null;
  isLoading: boolean;
  loadError: CorrectionDetailLoadError | null;
  /** True when someone changed the request since it was loaded; the page offers a refresh instead of updating itself. */
  hasNewActivity: boolean;
  isActionRunning: boolean;
  notice: CorrectionActionNotice | null;
  dismissNotice: () => void;
  reload: () => void;
  /**
   * Runs a change, then reloads the request. Returns false if the change failed; a 409 (closed or changed meanwhile)
   * also reloads the request so the user sees its current state.
   */
  runAction: (action: () => Promise<void>, successMessage?: string, onFailure?: (message: string) => void) => Promise<boolean>;
}

const isAbort = (cause: unknown) => cause instanceof DOMException && cause.name === "AbortError";

const failureMessage = (cause: unknown, fallback: string) =>
  cause instanceof Error && cause.message ? cause.message : fallback;

/**
 * Loads one data correction request, marks it as seen after every load (which clears its update badge), and polls its
 * activity stamp to tell when someone else changed it.
 */
export function useCorrectionDetail(requestId: number): CorrectionDetailState {
  const [detail, setDetail] = useState<CorrectionRequestDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<CorrectionDetailLoadError | null>(null);
  const [hasNewActivity, setHasNewActivity] = useState(false);
  const [isActionRunning, setIsActionRunning] = useState(false);
  const [notice, setNotice] = useState<CorrectionActionNotice | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const loadedStamp = useRef<string | null>(null);
  const reload = useCallback(() => setReloadToken((token) => token + 1), []);
  const isValidId = Number.isInteger(requestId) && requestId > 0;

  useEffect(() => {
    if (!isValidId) {
      setIsLoading(false);
      setLoadError({ status: 404, message: "This request does not exist." });
      return;
    }
    const controller = new AbortController();
    setIsLoading(true);
    getCorrectionRequest(requestId, controller.signal)
      .then((loaded) => {
        loadedStamp.current = loaded.lastActivityAt;
        setDetail(loaded);
        setLoadError(null);
        setHasNewActivity(false);
        markCorrectionRequestSeen(requestId)
          .then(requestDataCorrectionUpdatesRefresh)
          .catch(() => {
            // Only the update badge depends on this; the next visit marks the request as seen again.
          });
      })
      .catch((cause) => {
        if (isAbort(cause)) return;
        setLoadError({
          status: cause instanceof DataCorrectionApiError ? cause.status : null,
          message: failureMessage(cause, "Unable to load the data correction request."),
        });
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [requestId, isValidId, reloadToken]);

  useEffect(() => {
    if (!isValidId) return;
    let controller: AbortController | null = null;
    const check = () => {
      if (loadedStamp.current === null) return;
      controller?.abort();
      controller = new AbortController();
      getCorrectionActivityStamp(requestId, controller.signal)
        .then((stamp) => {
          if (loadedStamp.current !== null && Date.parse(stamp) !== Date.parse(loadedStamp.current)) setHasNewActivity(true);
        })
        .catch(() => {
          // A missed check is harmless; the next one tries again.
        });
    };
    // Returning to the window checks for news, or retries a load that failed.
    const handleFocus = () => (loadedStamp.current === null ? reload() : check());
    const interval = window.setInterval(check, CORRECTION_ACTIVITY_POLL_MS);
    window.addEventListener("focus", handleFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
      controller?.abort();
    };
  }, [requestId, isValidId, reload]);

  const runAction = useCallback(
    /** onFailure receives the shown failure message, e.g. so a dialog can stay open and show it too. */
    async (action: () => Promise<void>, successMessage?: string, onFailure?: (message: string) => void) => {
      setIsActionRunning(true);
      setNotice(null);
      try {
        await action();
        if (successMessage) setNotice({ tone: "success", message: successMessage });
        reload();
        return true;
      } catch (cause) {
        if (cause instanceof DataCorrectionApiError && cause.status === 409) {
          const message = `${failureMessage(cause, "The request changed meanwhile.")} The request was reloaded, so you see its current state.`;
          setNotice({ tone: "warning", message });
          onFailure?.(message);
          reload();
        } else {
          const message = failureMessage(cause, "The change could not be saved.");
          setNotice({ tone: "error", message });
          onFailure?.(message);
        }
        return false;
      } finally {
        setIsActionRunning(false);
      }
    },
    [reload],
  );

  const dismissNotice = useCallback(() => setNotice(null), []);

  return { detail, isLoading, loadError, hasNewActivity, isActionRunning, notice, dismissNotice, reload, runAction };
}
