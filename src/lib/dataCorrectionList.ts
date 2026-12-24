import type {
  CorrectionKind,
  CorrectionListStamp,
  CorrectionOperation,
  CorrectionParticipant,
  CorrectionRequestSummary,
  CorrectionStatus,
} from "@/models/DataCorrection";

/** The groups of the corrections overview, in display order. Approved includes approvedWithChanges. */
export const CORRECTION_GROUPS = ["pending", "approved", "rejected", "withdrawn"] as const;

export type CorrectionGroup = (typeof CORRECTION_GROUPS)[number];

export const correctionGroupLabels: Record<CorrectionGroup, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

export const correctionKindLabels: Record<CorrectionKind, string> = {
  dailyPrice: "Daily price",
  dividendPayout: "Dividend payout",
  split: "Split",
};

export const correctionStatusLabels: Record<CorrectionStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  approvedWithChanges: "Approved with changes",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

export function groupOfStatus(status: CorrectionStatus): CorrectionGroup {
  return status === "approvedWithChanges" ? "approved" : status;
}

/** What the request currently suggests, e.g. "Add missing split" or "Correct daily price". */
export function correctionActionTitle(kind: CorrectionKind, operation: CorrectionOperation): string {
  const subject = correctionKindLabels[kind].toLowerCase();
  switch (operation) {
    case "add":
      return `Add missing ${subject}`;
    case "update":
      return `Correct ${subject}`;
    case "delete":
      return `Remove ${subject}`;
  }
}

/**
 * A summary with the notification flags merged from the polled update summary: hasUpdates for the user's own requests
 * with news, isNewForReviewer for pending requests a reviewer has never viewed.
 */
export type CorrectionListItem = CorrectionRequestSummary & { hasUpdates: boolean; isNewForReviewer: boolean };

export type GroupedCorrectionRequests = Record<CorrectionGroup, CorrectionListItem[]>;

/**
 * Groups requests by status. A request counts as updated if either the list or the more recently polled update summary
 * says so; it is new for a reviewer if the summary lists it as unseen and it is still pending. Within a group, requests
 * with a notification come first, then the most recent: pending requests by last activity, closed requests by when they
 * were closed.
 */
export function groupCorrectionRequests(
  requests: readonly CorrectionRequestSummary[],
  updatedOwnRequestIds: readonly number[] = [],
  unseenPendingRequestIds: readonly number[] = [],
): GroupedCorrectionRequests {
  const updatedIds = new Set(updatedOwnRequestIds);
  const unseenIds = new Set(unseenPendingRequestIds);
  const groups: GroupedCorrectionRequests = { pending: [], approved: [], rejected: [], withdrawn: [] };
  for (const request of requests) {
    groups[groupOfStatus(request.status)].push({
      ...request,
      hasUpdates: request.hasUpdates || updatedIds.has(request.id),
      isNewForReviewer: request.status === "pending" && unseenIds.has(request.id),
    });
  }
  for (const group of CORRECTION_GROUPS) groups[group].sort(compareListItems);
  return groups;
}

function hasNotification(item: CorrectionListItem): boolean {
  return item.hasUpdates || item.isNewForReviewer;
}

function sortTime(item: CorrectionListItem): number {
  const time = Date.parse(item.status === "pending" ? item.lastActivityAt : item.closedAt ?? item.lastActivityAt);
  return Number.isNaN(time) ? 0 : time;
}

function compareListItems(first: CorrectionListItem, second: CorrectionListItem): number {
  if (hasNotification(first) !== hasNotification(second)) return hasNotification(first) ? -1 : 1;
  return sortTime(second) - sortTime(first) || second.id - first.id;
}

/** The header tooltip text for the update summary, e.g. "2 of your requests have updates · 1 new request to review". */
export function describeNotifications(updatedOwnRequestCount: number, unseenPendingRequestCount: number): string {
  const parts: string[] = [];
  if (updatedOwnRequestCount > 0) {
    parts.push(`${updatedOwnRequestCount} of your requests ${updatedOwnRequestCount === 1 ? "has" : "have"} updates`);
  }
  if (unseenPendingRequestCount > 0) {
    parts.push(`${unseenPendingRequestCount} new ${unseenPendingRequestCount === 1 ? "request" : "requests"} to review`);
  }
  return parts.length > 0 ? parts.join(" · ") : "No new updates";
}

/** The list fingerprint the server would report for exactly these requests (see the ListStamp endpoint). */
export function listStampOfRequests(requests: readonly CorrectionRequestSummary[]): CorrectionListStamp {
  let latest: number | null = null;
  let lastActivityAt: string | null = null;
  for (const request of requests) {
    const time = Date.parse(request.lastActivityAt);
    if (!Number.isNaN(time) && (latest === null || time > latest)) {
      latest = time;
      lastActivityAt = request.lastActivityAt;
    }
  }
  return { requestCount: requests.length, lastActivityAt };
}

/** Whether the polled stamp shows requests or activity the loaded list does not have yet. */
export function hasNewListActivity(loaded: CorrectionListStamp, polled: CorrectionListStamp): boolean {
  if (polled.requestCount !== loaded.requestCount) return true;
  if (polled.lastActivityAt === null) return false;
  if (loaded.lastActivityAt === null) return true;
  return Date.parse(polled.lastActivityAt) > Date.parse(loaded.lastActivityAt);
}

/** Why the current user cannot upvote, matching the server rule (pending requests of other users only); null if they can. */
export function upvoteUnavailableReason(isOwnRequest: boolean, status: CorrectionStatus): string | null {
  if (isOwnRequest) return "You cannot upvote your own request";
  if (status !== "pending") return "Closed requests cannot be upvoted";
  return null;
}

/** Whether the current user may upvote or remove the upvote: only on pending requests of other users. */
export function canToggleUpvote(request: CorrectionRequestSummary): boolean {
  return upvoteUnavailableReason(request.requester.isCurrentUser, request.status) === null;
}

/** The request after toggling the current user's upvote, for an optimistic update. */
export function withToggledUpvote<T extends CorrectionRequestSummary>(request: T): T {
  return request.hasUpvoted
    ? { ...request, hasUpvoted: false, upvoteCount: Math.max(0, request.upvoteCount - 1) }
    : { ...request, hasUpvoted: true, upvoteCount: request.upvoteCount + 1 };
}

export function participantName(participant: CorrectionParticipant | null): string {
  if (!participant || participant.isDeleted) return "Deleted user";
  const name = participant.displayName?.trim() || "Unknown user";
  return participant.isCurrentUser ? `${name} (you)` : name;
}

const relativeTimeUnits: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 60 * 60],
  ["month", 30 * 24 * 60 * 60],
  ["week", 7 * 24 * 60 * 60],
  ["day", 24 * 60 * 60],
  ["hour", 60 * 60],
  ["minute", 60],
];

/** A short relative time such as "5 minutes ago"; "just now" below a minute (also for slightly future clock skew). */
export function formatRelativeTime(isoTimestamp: string, now: number, locale?: string): string {
  const time = Date.parse(isoTimestamp);
  if (Number.isNaN(time)) return isoTimestamp;

  const elapsedSeconds = Math.max(0, (now - time) / 1000);
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  for (const [unit, unitSeconds] of relativeTimeUnits) {
    if (elapsedSeconds >= unitSeconds) return formatter.format(-Math.floor(elapsedSeconds / unitSeconds), unit);
  }
  return "just now";
}
