"use client";

import { useCallback, useEffect, useState } from "react";
import { AUTH_CHANGED_EVENT } from "@/api/authenticatedFetch";
import {
  DataCorrectionApiError,
  getCorrectionListStamp,
  listCorrectionRequests,
  removeCorrectionUpvote,
  upvoteCorrectionRequest,
} from "@/api/dataCorrectionApi";
import { hasNewListActivity, listStampOfRequests, withToggledUpvote } from "@/lib/dataCorrectionList";
import type { CorrectionListStamp, CorrectionRequestSummary } from "@/models/DataCorrection";

export interface CorrectionRequestsState {
  /** Null until the first load succeeded. */
  requests: CorrectionRequestSummary[] | null;
  isLoading: boolean;
  /** The message of the last failed load; the last loaded list stays available. */
  loadError: string | null;
  /** The message of the last failed upvote change, with the request it belongs to. */
  upvoteError: { requestId: number; message: string } | null;
  /** Requests whose upvote change is in flight. */
  pendingUpvoteIds: ReadonlySet<number>;
  reload: () => void;
  /** Toggles the current user's upvote on the request as currently displayed. */
  toggleUpvote: (request: CorrectionRequestSummary) => void;
  /** The polled list stamp shows new requests or activity; the list is only reloaded when the user asks for it. */
  hasNewActivity: boolean;
}

/** How often the list stamp is polled while the overview is open. */
export const CORRECTION_LIST_POLL_MS = 60_000;

const errorMessage = (cause: unknown, fallback: string) =>
  cause instanceof Error && cause.message ? cause.message : fallback;

const isAbort = (cause: unknown) => cause instanceof DOMException && cause.name === "AbortError";

/**
 * Loads all data correction requests, reloads them when the account changes, and toggles the current user's upvote
 * optimistically (rolled back if the server refuses). About every minute and when the window regains focus, it polls the
 * cheap list stamp and only flags new activity instead of reloading, so the list does not shift under the user.
 */
export function useCorrectionRequests(): CorrectionRequestsState {
  const [requests, setRequests] = useState<CorrectionRequestSummary[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [upvoteError, setUpvoteError] = useState<CorrectionRequestsState["upvoteError"]>(null);
  const [pendingUpvoteIds, setPendingUpvoteIds] = useState<ReadonlySet<number>>(new Set());
  const [reloadToken, setReloadToken] = useState(0);
  const [loadedStamp, setLoadedStamp] = useState<CorrectionListStamp | null>(null);
  const [hasNewActivity, setHasNewActivity] = useState(false);
  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    listCorrectionRequests(controller.signal)
      .then((loaded) => {
        setRequests(loaded);
        setLoadedStamp(listStampOfRequests(loaded));
        setHasNewActivity(false);
        setLoadError(null);
      })
      .catch((cause) => {
        if (!isAbort(cause)) setLoadError(errorMessage(cause, "Unable to load data correction requests."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [reloadToken]);

  useEffect(() => {
    window.addEventListener(AUTH_CHANGED_EVENT, reload);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, reload);
  }, [reload]);

  useEffect(() => {
    if (!loadedStamp || hasNewActivity) return;
    let controller: AbortController | null = null;
    const check = () => {
      controller?.abort();
      controller = new AbortController();
      getCorrectionListStamp(controller.signal)
        .then((polled) => {
          if (hasNewListActivity(loadedStamp, polled)) setHasNewActivity(true);
        })
        .catch(() => {
          // A failed poll is only a missed hint; the next poll tries again.
        });
    };
    const interval = window.setInterval(check, CORRECTION_LIST_POLL_MS);
    window.addEventListener("focus", check);
    return () => {
      controller?.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", check);
    };
  }, [loadedStamp, hasNewActivity]);

  const replaceRequest = (requestId: number, update: (request: CorrectionRequestSummary) => CorrectionRequestSummary) =>
    setRequests((current) => current?.map((request) => (request.id === requestId ? update(request) : request)) ?? current);

  const toggleUpvote = useCallback((request: CorrectionRequestSummary) => {
    const requestId = request.id;
    const wasUpvoted = request.hasUpvoted;
    setUpvoteError(null);
    setPendingUpvoteIds((ids) => new Set(ids).add(requestId));
    replaceRequest(requestId, withToggledUpvote);
    (wasUpvoted ? removeCorrectionUpvote(requestId) : upvoteCorrectionRequest(requestId))
      .catch((cause) => {
        replaceRequest(requestId, (current) => (current.hasUpvoted === wasUpvoted ? current : withToggledUpvote(current)));
        setUpvoteError({ requestId, message: errorMessage(cause, "Unable to change the upvote.") });
        // The request was closed or changed meanwhile; show its current state.
        if (cause instanceof DataCorrectionApiError && cause.status === 409) reload();
      })
      .finally(() =>
        setPendingUpvoteIds((ids) => {
          const remaining = new Set(ids);
          remaining.delete(requestId);
          return remaining;
        }),
      );
  }, [reload]);

  return { requests, isLoading, loadError, upvoteError, pendingUpvoteIds, reload, toggleUpvote, hasNewActivity };
}
