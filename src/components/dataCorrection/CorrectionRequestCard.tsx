"use client";

import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { CorrectionKindBadge, CorrectionStatusBadge } from "@/components/dataCorrection/CorrectionBadges";
import { UpvoteButton } from "@/components/dataCorrection/UpvoteButton";
import {
  correctionActionTitle,
  formatRelativeTime,
  participantName,
  upvoteUnavailableReason,
  type CorrectionListItem,
} from "@/lib/dataCorrectionList";
import { formatDate, formatDateTime } from "@/lib/formatting";

interface CorrectionRequestCardProps {
  request: CorrectionListItem;
  now: number;
  /** Muted look, used for withdrawn requests. */
  muted?: boolean;
  isUpvotePending: boolean;
  upvoteError: string | null;
  onToggleUpvote: (request: CorrectionListItem) => void;
}

/**
 * One request in the overview. The whole card opens the request; the security link and the upvote button sit above the
 * card link so they stay separately clickable.
 */
export function CorrectionRequestCard({ request, now, muted = false, isUpvotePending, upvoteError, onToggleUpvote }: CorrectionRequestCardProps) {
  const dataPointDate = formatDate(request.dataPointDate);
  const title = correctionActionTitle(request.kind, request.operation);
  const isClosed = request.status !== "pending";
  const hasNotification = request.hasUpdates || request.isNewForReviewer;
  const notificationLabel = [request.hasUpdates ? "has new updates" : null, request.isNewForReviewer ? "new for review" : null]
    .filter((label) => label !== null)
    .map((label) => `, ${label}`)
    .join("");
  const timeLabel = isClosed && request.closedAt
    ? { prefix: "Closed", timestamp: request.closedAt }
    : { prefix: "Active", timestamp: request.lastActivityAt };

  return (
    <article
      className={`group relative flex flex-col gap-4 rounded-2xl border p-5 shadow-xl shadow-slate-950/20 transition-[border-color,box-shadow,background-color] duration-200 hover:bg-slate-900/80 has-[.correction-card-link:focus-visible]:outline has-[.correction-card-link:focus-visible]:outline-2 has-[.correction-card-link:focus-visible]:outline-offset-2 has-[.correction-card-link:focus-visible]:outline-sky-400 ${
        hasNotification
          ? "border-sky-300/50 bg-slate-900/70 shadow-[0_0_26px_-6px_rgba(56,189,248,0.55)] hover:shadow-[0_0_32px_-4px_rgba(56,189,248,0.65)]"
          : "border-sky-200/10 bg-slate-900/60 hover:border-sky-300/35 hover:shadow-[0_0_22px_-8px_rgba(56,189,248,0.45)]"
      } ${muted ? "opacity-70 hover:opacity-100" : ""}`}
    >
      <div className="flex items-start justify-between gap-3">
        <Link
          href={`/security/${request.securityId}`}
          className="relative z-10 min-w-0 rounded-md transition-colors hover:text-sky-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          <span className="block truncate font-semibold text-slate-100 group-hover:text-white">{request.securityName}</span>
          <span className="block !text-xs font-medium uppercase tracking-wider text-sky-300/80">{request.securitySymbol}</span>
        </Link>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {isClosed && <CorrectionStatusBadge status={request.status} />}
          {request.isNewForReviewer && (
            <span
              title="You have not viewed this request yet"
              className="inline-flex items-center rounded-full bg-sky-300 px-2.5 py-0.5 !text-xs font-bold uppercase tracking-wider text-[#02182c] shadow-[0_0_12px_rgba(56,189,248,0.6)]"
            >
              New
            </span>
          )}
          {request.hasUpdates && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-300/40 bg-sky-400/15 px-2.5 py-0.5 !text-xs font-semibold text-sky-100">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-sky-300 shadow-[0_0_6px_2px_rgba(56,189,248,0.7)] motion-safe:animate-[notification-dot-pulse_2.4s_ease-in-out_infinite]"
              />
              New updates
            </span>
          )}
        </div>
      </div>

      <div className="min-w-0">
        <h3 className="text-base font-semibold text-white">
          <Link
            href={`/corrections/${request.id}`}
            aria-label={`${title} for ${request.securitySymbol} on ${dataPointDate}${notificationLabel}`}
            className="correction-card-link outline-none after:absolute after:inset-0 after:rounded-2xl after:content-['']"
          >
            {title}
          </Link>
        </h3>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <CorrectionKindBadge kind={request.kind} />
          <span className="!text-xs text-slate-400">
            Data point <time dateTime={request.dataPointDate} className="font-medium text-slate-200">{dataPointDate}</time>
          </span>
        </div>
      </div>

      <div className="mt-auto flex items-end justify-between gap-3 border-t border-sky-100/10 pt-4">
        <div className="min-w-0 !text-xs leading-relaxed text-slate-400">
          <p className="truncate">
            by{" "}
            <span className={request.requester.isDeleted ? "italic text-slate-500" : "font-medium text-slate-200"}>
              {participantName(request.requester)}
            </span>
            {" · "}
            <time dateTime={request.openedAt} title={formatDateTime(request.openedAt)}>
              opened {formatRelativeTime(request.openedAt, now)}
            </time>
          </p>
          <p className="flex items-center gap-3">
            <time dateTime={timeLabel.timestamp} title={formatDateTime(timeLabel.timestamp)}>
              {timeLabel.prefix} {formatRelativeTime(timeLabel.timestamp, now)}
            </time>
            <span className="inline-flex items-center gap-1" aria-label={`${request.messageCount} messages`}>
              <MessageSquare size={13} aria-hidden="true" />
              {request.messageCount}
            </span>
          </p>
        </div>
        <UpvoteButton
          upvoteCount={request.upvoteCount}
          hasUpvoted={request.hasUpvoted}
          unavailableReason={upvoteUnavailableReason(request.requester.isCurrentUser, request.status)}
          isPending={isUpvotePending}
          onToggle={() => onToggleUpvote(request)}
        />
      </div>
      {upvoteError && (
        <p role="alert" className="relative z-10 -mt-2 !text-xs text-rose-300">
          {upvoteError}
        </p>
      )}
    </article>
  );
}
