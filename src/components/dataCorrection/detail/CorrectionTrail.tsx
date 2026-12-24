"use client";

import { AlertTriangle, Flag, FlagOff, GitCommitVertical, MessageSquare, ShieldCheck, Star } from "lucide-react";
import { DataPointComparison } from "@/components/dataCorrection/detail/DataPointComparison";
import { ParticipantName } from "@/components/dataCorrection/detail/ParticipantName";
import { revisionBaseLabel, type AnyCorrectionRevision, type CorrectionTrailItem } from "@/lib/dataCorrectionDetail";
import { correctionActionTitle, formatRelativeTime } from "@/lib/dataCorrectionList";
import { formatDateTime } from "@/lib/formatting";
import type { CorrectionMessage, CorrectionRequestDetail } from "@/models/DataCorrection";

interface TrailProps {
  detail: CorrectionRequestDetail;
  items: CorrectionTrailItem[];
  now: number;
  isActionRunning: boolean;
  onSetFixCandidate: (revisionNumber: number) => void;
  onClearFixCandidate: () => void;
}

/** Messages and revisions of a request, newest first. */
export function CorrectionTrail({ detail, items, now, isActionRunning, onSetFixCandidate, onClearFixCandidate }: TrailProps) {
  return (
    <ol className="relative space-y-4 before:absolute before:bottom-4 before:left-[1.1rem] before:top-4 before:w-px before:bg-sky-200/10" aria-label="Request history, newest first">
      {items.map((item) => (
        <li key={item.key} className="relative pl-11">
          {item.type === "message" ? (
            <MessageItem message={item.message} now={now} />
          ) : (
            <RevisionItem
              detail={detail}
              revision={item.revision}
              now={now}
              isActionRunning={isActionRunning}
              onSetFixCandidate={onSetFixCandidate}
              onClearFixCandidate={onClearFixCandidate}
            />
          )}
        </li>
      ))}
    </ol>
  );
}

function TrailIcon({ children, highlighted = false }: { children: React.ReactNode; highlighted?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`absolute left-0 top-3 grid h-9 w-9 place-items-center rounded-full border ${
        highlighted ? "border-sky-300/60 bg-sky-400/20 text-sky-100 shadow-[0_0_12px_rgba(56,189,248,0.45)]" : "border-sky-200/15 bg-slate-900 text-slate-400"
      }`}
    >
      {children}
    </span>
  );
}

function Timestamp({ iso, now }: { iso: string; now: number }) {
  return (
    <time dateTime={iso} title={formatDateTime(iso)} className="!text-xs text-slate-500">
      {formatRelativeTime(iso, now)}
    </time>
  );
}

function MessageItem({ message, now }: { message: CorrectionMessage; now: number }) {
  return (
    <article className="rounded-2xl border border-sky-200/10 bg-slate-900/50 px-5 py-4">
      <TrailIcon><MessageSquare size={15} /></TrailIcon>
      <header className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
        <ParticipantName participant={message.author} />
        <Timestamp iso={message.createdAt} now={now} />
      </header>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-200">{message.text}</p>
    </article>
  );
}

function RevisionItem({
  detail,
  revision,
  now,
  isActionRunning,
  onSetFixCandidate,
  onClearFixCandidate,
}: { detail: CorrectionRequestDetail; revision: AnyCorrectionRevision } & Omit<TrailProps, "detail" | "items">) {
  const isFixCandidate = detail.fixCandidateRevisionNumber === revision.number;
  const isApproved = detail.approvedRevisionNumber === revision.number;
  const canFlag = detail.permissions.canReview;

  return (
    <article
      className={`rounded-2xl border px-5 py-4 transition-colors ${
        isApproved
          ? "border-emerald-300/40 bg-emerald-400/[0.06]"
          : isFixCandidate
            ? "border-sky-300/40 bg-sky-400/[0.06] shadow-[0_0_22px_-10px_rgba(56,189,248,0.6)]"
            : "border-sky-200/10 bg-slate-900/60"
      }`}
    >
      <TrailIcon highlighted={isFixCandidate || isApproved}><GitCommitVertical size={16} /></TrailIcon>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-white">Revision {revision.number}</h3>
            <span className="text-sm text-slate-400">· {correctionActionTitle(detail.kind, revision.operation)}</span>
            {revision.isByRequester && (
              <span className="rounded-full border border-slate-500/30 bg-slate-700/30 px-2 py-0.5 !text-xs text-slate-300">by requester</span>
            )}
            {isFixCandidate && (
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-300/40 bg-sky-400/15 px-2 py-0.5 !text-xs font-semibold text-sky-100">
                <Star size={12} aria-hidden="true" fill="currentColor" />
                Fix candidate
              </span>
            )}
            {isApproved && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/40 bg-emerald-400/15 px-2 py-0.5 !text-xs font-semibold text-emerald-100">
                <ShieldCheck size={12} aria-hidden="true" />
                Approved
              </span>
            )}
          </div>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm">
            <ParticipantName participant={revision.author} />
            <Timestamp iso={revision.createdAt} now={now} />
          </p>
        </div>
        {canFlag && (
          <button
            type="button"
            disabled={isActionRunning}
            onClick={() => (isFixCandidate ? onClearFixCandidate() : onSetFixCandidate(revision.number))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200/15 px-3 py-1.5 !text-xs font-medium text-slate-300 transition-[color,background-color,border-color,box-shadow] hover:border-sky-300/40 hover:bg-sky-400/10 hover:text-sky-100 hover:shadow-[0_0_12px_rgba(56,189,248,0.3)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isFixCandidate ? <FlagOff size={13} aria-hidden="true" /> : <Flag size={13} aria-hidden="true" />}
            {isFixCandidate ? "Unflag fix candidate" : "Flag as fix candidate"}
          </button>
        )}
      </header>
      <div className="mt-3">
        <DataPointComparison
          kind={detail.kind}
          original={revision.baseData ?? detail.original}
          originalLabel={revisionBaseLabel(detail.original, revision)}
          proposed={revision.proposedData}
          operation={revision.operation}
          proposedLabel={`Revision ${revision.number}`}
          caption={`Revision ${revision.number} compared with the stored data point it was made against`}
        />
      </div>
      {revision.problem && (
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300/25 bg-amber-400/[0.06] px-3 py-2 !text-xs text-amber-100">
          <AlertTriangle size={13} aria-hidden="true" className="mt-px shrink-0" />
          <span>Cannot be applied as it is: {revision.problem}</span>
        </p>
      )}
    </article>
  );
}
