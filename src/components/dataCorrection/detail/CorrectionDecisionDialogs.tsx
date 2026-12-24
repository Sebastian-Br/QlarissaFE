"use client";

import { useId, useState, type FormEvent } from "react";
import { AlertTriangle, Star } from "lucide-react";
import { CorrectionStatusBadge } from "@/components/dataCorrection/CorrectionBadges";
import {
  CorrectionDialog,
  dialogCancelButtonClass,
  dialogDangerButtonClass,
  dialogPrimaryButtonClass,
} from "@/components/dataCorrection/detail/CorrectionDialog";
import { DataPointComparison } from "@/components/dataCorrection/detail/DataPointComparison";
import { MessageField } from "@/components/dataCorrection/detail/MessageField";
import { ParticipantName } from "@/components/dataCorrection/detail/ParticipantName";
import {
  approvalOutcome,
  measureMessage,
  orderApprovalOptions,
  revisionBaseLabel,
  type AnyCorrectionRevision,
} from "@/lib/dataCorrectionDetail";
import { correctionActionTitle, formatRelativeTime } from "@/lib/dataCorrectionList";
import type { CorrectionRequestDetail } from "@/models/DataCorrection";

interface DecisionDialogProps {
  detail: CorrectionRequestDetail;
  isSubmitting: boolean;
  onClose: () => void;
}

/**
 * Approves one revision, which applies it to the stored market data. The fix candidate is pinned at the top and
 * preselected (otherwise the latest revision) unless it cannot be applied; revisions the server reports a problem for
 * (e.g. the stored data changed since they were made) are shown with the reason and cannot be chosen. The preview tells
 * whether the request ends up approved as requested or approved with changes. error is the server's last failure message.
 */
export function ApproveDialog({
  detail,
  now,
  isSubmitting,
  error,
  onClose,
  onApprove,
}: DecisionDialogProps & { now: number; error: string | null; onApprove: (revisionNumber: number, message: string) => void }) {
  const groupName = useId();
  const options = orderApprovalOptions(detail.revisions as AnyCorrectionRevision[], detail.fixCandidateRevisionNumber);
  const [selectedNumber, setSelectedNumber] = useState<number | null>(
    () => (options.find((option) => !option.problem) ?? null)?.number ?? null,
  );
  const [message, setMessage] = useState("");
  const selected = options.find((option) => option.number === selectedNumber && !option.problem) ?? null;
  const messageLength = measureMessage(message, detail.maxMessageLength);
  const canSubmit = selected !== null && !messageLength.isOverLimit && !isSubmitting;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (canSubmit) onApprove(selected.number, message);
  };

  return (
    <CorrectionDialog title="Approve request" description="Choose the revision to approve. Approving applies it to the stored market data right away." onClose={onClose} wide>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <fieldset>
          <legend className="text-sm text-slate-400">Revision</legend>
          <div role="radiogroup" className="mt-2 flex flex-col gap-2">
            {options.map((revision) => {
              const isSelected = revision.number === selected?.number;
              const problemId = `${groupName}-problem-${revision.number}`;
              return (
                <label
                  key={revision.number}
                  className={`flex gap-3 rounded-xl border px-4 py-3 transition-[border-color,background-color,box-shadow] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-sky-400 ${
                    revision.problem
                      ? "cursor-not-allowed border-amber-300/15 bg-slate-950/30 opacity-80"
                      : isSelected
                        ? "cursor-pointer border-sky-300/60 bg-sky-400/10 shadow-[0_0_16px_-6px_rgba(56,189,248,0.6)]"
                        : "cursor-pointer border-sky-200/10 bg-slate-950/40 hover:border-sky-300/35"
                  }`}
                >
                  <input
                    type="radio"
                    name={groupName}
                    value={revision.number}
                    checked={isSelected}
                    onChange={() => setSelectedNumber(revision.number)}
                    disabled={isSubmitting || Boolean(revision.problem)}
                    aria-describedby={revision.problem ? problemId : undefined}
                    className="mt-1 accent-sky-300"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-white">Revision {revision.number}</span>
                      <span className="text-slate-400">· {correctionActionTitle(detail.kind, revision.operation)}</span>
                      {revision.number === detail.fixCandidateRevisionNumber && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-sky-300/40 bg-sky-400/15 px-2 py-0.5 !text-xs font-semibold text-sky-100">
                          <Star size={11} aria-hidden="true" fill="currentColor" />
                          Fix candidate
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 !text-xs text-slate-500">
                      <ParticipantName participant={revision.author} />
                      {revision.isByRequester && <span>(requester)</span>}
                      <span>· {formatRelativeTime(revision.createdAt, now)}</span>
                    </span>
                    {revision.problem && (
                      <span id={problemId} className="mt-1.5 flex items-start gap-1.5 !text-xs text-amber-200/90">
                        <AlertTriangle size={13} aria-hidden="true" className="mt-px shrink-0" />
                        <span>Cannot be applied: {revision.problem}</span>
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {selected && (
          <div className="flex flex-col gap-3">
            <p className="flex flex-wrap items-center gap-2 text-sm text-slate-300" aria-live="polite">
              Outcome: <CorrectionStatusBadge status={approvalOutcome(selected)} />
              <span className="text-slate-500">
                {selected.isByRequester ? "This is the requester's own proposal." : "This revision is not the requester's own proposal."}
              </span>
            </p>
            <DataPointComparison
              kind={detail.kind}
              original={selected.baseData ?? detail.original}
              originalLabel={revisionBaseLabel(detail.original, selected)}
              proposed={selected.proposedData}
              operation={selected.operation}
              proposedLabel={`Revision ${selected.number}`}
              caption={`Revision ${selected.number} compared with the stored data point it was made against`}
            />
          </div>
        )}
        {!selected && options.length > 0 && (
          <p className="rounded-xl border border-amber-300/25 bg-amber-400/[0.06] px-4 py-3 text-sm text-amber-100">
            No revision can be applied to the stored data as it is now. Propose a revision based on the current values first.
          </p>
        )}

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-300/30 bg-rose-400/[0.08] px-4 py-3 text-sm text-rose-100">
            <AlertTriangle size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </p>
        )}

        <MessageField label="Message" value={message} onChange={setMessage} maxLength={detail.maxMessageLength} disabled={isSubmitting} rows={2} />

        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} disabled={isSubmitting} className={dialogCancelButtonClass}>Cancel</button>
          <button type="submit" disabled={!canSubmit} className={dialogPrimaryButtonClass}>
            {isSubmitting ? "Approving…" : selected ? `Approve revision ${selected.number}` : "Approve"}
          </button>
        </div>
      </form>
    </CorrectionDialog>
  );
}

/** Rejects the request; the reason is required and becomes the last message. */
export function RejectDialog({ detail, isSubmitting, onClose, onReject }: DecisionDialogProps & { onReject: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  const length = measureMessage(reason, detail.maxMessageLength);
  const canSubmit = !length.isEmpty && !length.isOverLimit && !isSubmitting;

  return (
    <CorrectionDialog title="Reject request" description="The reason is shown to everyone in the request's trail." onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit) onReject(reason);
        }}
        className="flex flex-col gap-5"
      >
        <MessageField label="Reason" value={reason} onChange={setReason} maxLength={detail.maxMessageLength} disabled={isSubmitting} required autoFocus rows={4} />
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} disabled={isSubmitting} className={dialogCancelButtonClass}>Cancel</button>
          <button type="submit" disabled={!canSubmit} className={dialogDangerButtonClass}>{isSubmitting ? "Rejecting…" : "Reject request"}</button>
        </div>
      </form>
    </CorrectionDialog>
  );
}

/** Lets the requester withdraw the request, optionally saying why. */
export function WithdrawDialog({ detail, isSubmitting, onClose, onWithdraw }: DecisionDialogProps & { onWithdraw: (message: string) => void }) {
  const [message, setMessage] = useState("");
  const length = measureMessage(message, detail.maxMessageLength);
  const canSubmit = !length.isOverLimit && !isSubmitting;

  return (
    <CorrectionDialog title="Withdraw request?" description="The request will be closed as withdrawn. This cannot be undone." onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit) onWithdraw(message);
        }}
        className="flex flex-col gap-5"
      >
        <MessageField label="Why are you withdrawing it?" value={message} onChange={setMessage} maxLength={detail.maxMessageLength} disabled={isSubmitting} autoFocus />
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} disabled={isSubmitting} className={dialogCancelButtonClass}>Keep request</button>
          <button type="submit" disabled={!canSubmit} className={dialogDangerButtonClass}>{isSubmitting ? "Withdrawing…" : "Withdraw request"}</button>
        </div>
      </form>
    </CorrectionDialog>
  );
}
