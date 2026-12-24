"use client";

import Link from "next/link";
import { CalendarDays, DatabaseZap } from "lucide-react";
import { CorrectionKindBadge, CorrectionStatusBadge } from "@/components/dataCorrection/CorrectionBadges";
import { UpvoteButton } from "@/components/dataCorrection/UpvoteButton";
import { DataPointComparison } from "@/components/dataCorrection/detail/DataPointComparison";
import { ParticipantName } from "@/components/dataCorrection/detail/ParticipantName";
import { revisionBaseLabel, shownRevision } from "@/lib/dataCorrectionDetail";
import {
  correctionActionTitle,
  correctionStatusLabels,
  formatRelativeTime,
  upvoteUnavailableReason,
} from "@/lib/dataCorrectionList";
import { formatDate, formatDateTime } from "@/lib/formatting";
import type { CorrectionRequestDetail } from "@/models/DataCorrection";

/** Summary of a request: what it is about, who asked, its state, upvotes, and the original next to the current proposal. */
export function CorrectionDetailHeader({
  detail,
  now,
  isUpvotePending,
  onToggleUpvote,
}: {
  detail: CorrectionRequestDetail;
  now: number;
  isUpvotePending: boolean;
  onToggleUpvote: () => void;
}) {
  const shown = shownRevision(detail);
  const operation = shown?.operation ?? (detail.original ? "update" : "add");
  const isClosed = detail.status !== "pending";
  const isApplied = detail.status === "approved" || detail.status === "approvedWithChanges";

  return (
    <section aria-labelledby="correction-title" className="rounded-2xl border border-sky-200/10 bg-slate-900/60 p-6 shadow-xl shadow-slate-950/20">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <CorrectionStatusBadge status={detail.status} />
            <CorrectionKindBadge kind={detail.kind} />
          </div>
          <h1 id="correction-title" className="mt-3 text-2xl font-semibold text-white">
            {correctionActionTitle(detail.kind, operation)}
          </h1>
          <Link
            href={`/security/${detail.securityId}`}
            className="mt-1 inline-flex items-baseline gap-2 rounded-md text-slate-200 transition-colors hover:text-sky-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <span className="font-medium">{detail.securityName}</span>
            <span className="!text-xs font-medium uppercase tracking-wider text-sky-300/80">{detail.securitySymbol}</span>
          </Link>
        </div>
        <UpvoteButton
          upvoteCount={detail.upvoteCount}
          hasUpvoted={detail.hasUpvoted}
          unavailableReason={upvoteUnavailableReason(detail.requester.isCurrentUser, detail.status)}
          isPending={isUpvotePending}
          onToggle={onToggleUpvote}
        />
      </div>

      <dl className="mt-5 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="!text-xs uppercase tracking-wider text-slate-500">Data point</dt>
          <dd className="mt-1 inline-flex items-center gap-1.5 font-medium text-slate-100">
            <CalendarDays size={14} className="text-sky-300" aria-hidden="true" />
            <time dateTime={detail.dataPointDate}>{formatDate(detail.dataPointDate)}</time>
          </dd>
        </div>
        <div>
          <dt className="!text-xs uppercase tracking-wider text-slate-500">Requested by</dt>
          <dd className="mt-1"><ParticipantName participant={detail.requester} /></dd>
        </div>
        <div>
          <dt className="!text-xs uppercase tracking-wider text-slate-500">Opened</dt>
          <dd className="mt-1 text-slate-300">
            <time dateTime={detail.openedAt} title={formatDateTime(detail.openedAt)}>{formatRelativeTime(detail.openedAt, now)}</time>
          </dd>
        </div>
        <div>
          <dt className="!text-xs uppercase tracking-wider text-slate-500">{isClosed ? correctionStatusLabels[detail.status] : "Last activity"}</dt>
          <dd className="mt-1 text-slate-300">
            {isClosed && detail.closedAt ? (
              <>
                <time dateTime={detail.closedAt} title={formatDateTime(detail.closedAt)}>{formatRelativeTime(detail.closedAt, now)}</time>
                {" by "}
                <ParticipantName participant={detail.closedBy} />
              </>
            ) : (
              <time dateTime={detail.lastActivityAt} title={formatDateTime(detail.lastActivityAt)}>{formatRelativeTime(detail.lastActivityAt, now)}</time>
            )}
          </dd>
        </div>
      </dl>

      {isApplied && detail.closedAt && (
        <p className="mt-5 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-300/25 bg-emerald-400/[0.07] px-4 py-2.5 text-sm text-emerald-100">
          <DatabaseZap size={15} aria-hidden="true" className="shrink-0 text-emerald-300" />
          <span>
            Revision {detail.approvedRevisionNumber} was applied to the stored market data{" "}
            <time dateTime={detail.closedAt} title={formatDateTime(detail.closedAt)}>{formatRelativeTime(detail.closedAt, now)}</time>.
          </span>
        </p>
      )}

      <div className="mt-6">
        <h2 className="mb-2 text-sm font-semibold text-slate-200">
          {shown ? revisionBaseLabel(detail.original, shown) : "Original"} vs.{" "}
          {detail.approvedRevisionNumber !== null ? `approved revision ${detail.approvedRevisionNumber}` : "current proposal"}
        </h2>
        <DataPointComparison
          kind={detail.kind}
          original={shown?.baseData ?? detail.original}
          originalLabel={shown ? revisionBaseLabel(detail.original, shown) : "Original"}
          proposed={shown?.proposedData ?? null}
          operation={operation}
          proposedLabel={shown ? `Revision ${shown.number}` : "Proposal"}
          caption="The original data point compared with the proposed correction"
        />
      </div>
    </section>
  );
}
