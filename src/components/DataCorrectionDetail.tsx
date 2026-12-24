"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Ban, CheckCircle2, Info, PencilLine, RefreshCw, Send, Undo2, X } from "lucide-react";
import {
  addCorrectionMessage,
  addCorrectionRevision,
  approveCorrectionRequest,
  clearCorrectionFixCandidate,
  rejectCorrectionRequest,
  removeCorrectionUpvote,
  setCorrectionFixCandidate,
  upvoteCorrectionRequest,
  withdrawCorrectionRequest,
} from "@/api/dataCorrectionApi";
import { CorrectionsPageHeader } from "@/components/dataCorrection/CorrectionsPageHeader";
import { NewActivityPill } from "@/components/dataCorrection/NewActivityPill";
import { ApproveDialog, RejectDialog, WithdrawDialog } from "@/components/dataCorrection/detail/CorrectionDecisionDialogs";
import { CorrectionDetailHeader } from "@/components/dataCorrection/detail/CorrectionDetailHeader";
import { dialogPrimaryButtonClass } from "@/components/dataCorrection/detail/CorrectionDialog";
import { CorrectionTrail } from "@/components/dataCorrection/detail/CorrectionTrail";
import { MessageField } from "@/components/dataCorrection/detail/MessageField";
import { RevisionForm } from "@/components/dataCorrection/detail/RevisionForm";
import { useCorrectionDetail, type CorrectionActionNotice, type CorrectionDetailState } from "@/hooks/useCorrectionDetail";
import { useNow } from "@/hooks/useNow";
import { buildCorrectionTrail, measureMessage, type AnyCorrectionRevision } from "@/lib/dataCorrectionDetail";
import type { CorrectionRequestDetail } from "@/models/DataCorrection";

type OpenDialog = "approve" | "reject" | "withdraw" | null;

const actionButtonClass =
  "inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-[color,background-color,border-color,box-shadow] duration-200 focus-visible:outline focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50";
const neutralActionClass = `${actionButtonClass} border-sky-200/15 bg-slate-900/60 text-slate-200 hover:border-sky-300/45 hover:bg-slate-800 hover:text-white hover:shadow-[0_0_14px_rgba(56,189,248,0.3)] focus-visible:outline-sky-400`;
const approveActionClass = `${actionButtonClass} border-emerald-300/40 bg-emerald-400/10 text-emerald-100 hover:bg-emerald-400/20 hover:shadow-[0_0_14px_rgba(52,211,153,0.35)] focus-visible:outline-emerald-300`;
const rejectActionClass = `${actionButtonClass} border-rose-300/40 bg-rose-400/10 text-rose-100 hover:bg-rose-400/20 hover:shadow-[0_0_14px_rgba(251,113,133,0.35)] focus-visible:outline-rose-300`;

/** One data correction request: summary, actions, discussion, and revision history. */
export default function DataCorrectionDetail() {
  const { id } = useParams<{ id: string }>();
  const state = useCorrectionDetail(Number(id));
  const { detail, isLoading, loadError, hasNewActivity, reload, notice, dismissNotice } = state;

  return (
    <main className="min-h-screen bg-[#02182c] text-slate-100">
      <div className="mx-auto w-full max-w-[1200px] px-5 pb-16 pt-6 sm:px-8 lg:px-12">
        <CorrectionsPageHeader backHref="/corrections" backLabel="All requests" />

        {hasNewActivity && <NewActivityPill onRefresh={reload} />}

        {notice && <NoticeBanner notice={notice} onDismiss={dismissNotice} />}

        {!detail && isLoading && (
          <div className="grid min-h-[50vh] place-items-center" role="status">
            <div className="text-center">
              <RefreshCw className="mx-auto text-sky-300 motion-safe:animate-spin" size={26} aria-hidden="true" />
              <p className="mt-4 text-slate-400">Loading request…</p>
            </div>
          </div>
        )}

        {!detail && !isLoading && loadError && (
          <div role="alert" className="mx-auto mt-12 max-w-xl rounded-xl border border-rose-400/40 bg-rose-950/30 p-6 text-center">
            <Info className="mx-auto text-rose-300" size={26} aria-hidden="true" />
            <h1 className="mt-3 text-lg font-semibold text-white">
              {loadError.status === 404 ? "Request not found" : loadError.status === 403 ? "Not allowed" : "Request unavailable"}
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              {loadError.status === 404 ? "This data correction request does not exist." : loadError.message}
            </p>
            <div className="mt-4 flex justify-center gap-3">
              {loadError.status !== 404 && (
                <button type="button" onClick={reload} className={neutralActionClass}>
                  <RefreshCw size={15} aria-hidden="true" />
                  Try again
                </button>
              )}
              <Link href="/corrections" className={neutralActionClass}>All requests</Link>
            </div>
          </div>
        )}

        {detail && <LoadedDetail detail={detail} state={state} />}
      </div>
    </main>
  );
}

function NoticeBanner({ notice, onDismiss }: { notice: CorrectionActionNotice; onDismiss: () => void }) {
  const toneClass = {
    success: "border-emerald-300/30 bg-emerald-950/30 text-emerald-100",
    warning: "border-amber-300/30 bg-amber-950/30 text-amber-100",
    error: "border-rose-400/40 bg-rose-950/30 text-rose-100",
  }[notice.tone];
  return (
    <div role={notice.tone === "success" ? "status" : "alert"} className={`mt-4 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${toneClass}`}>
      <p className="flex items-start gap-2">
        {notice.tone === "success" ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> : <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />}
        {notice.message}
      </p>
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="rounded-md p-0.5 opacity-70 transition-opacity hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400">
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

function LoadedDetail({ detail, state }: { detail: CorrectionRequestDetail; state: CorrectionDetailState }) {
  const { runAction, isActionRunning } = state;
  const now = useNow();
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
  const [isRevising, setIsRevising] = useState(false);
  const [message, setMessage] = useState("");
  const { permissions } = detail;
  const trail = useMemo(
    () => buildCorrectionTrail(detail.messages, detail.revisions as AnyCorrectionRevision[]),
    [detail.messages, detail.revisions],
  );
  const messageLength = measureMessage(message, detail.maxMessageLength);
  const [approveError, setApproveError] = useState<string | null>(null);
  const closeDialog = () => {
    setOpenDialog(null);
    setApproveError(null);
  };

  const postMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (messageLength.isEmpty || messageLength.isOverLimit) return;
    if (await runAction(() => addCorrectionMessage(detail.id, message.trim()))) setMessage("");
  };

  const toggleUpvote = () =>
    runAction(() => (detail.hasUpvoted ? removeCorrectionUpvote(detail.id) : upvoteCorrectionRequest(detail.id)));

  const hasActions = permissions.canRevise || permissions.canWithdraw || permissions.canReview;

  return (
    <div className="mt-6 flex flex-col gap-6">
      <CorrectionDetailHeader detail={detail} now={now} isUpvotePending={isActionRunning} onToggleUpvote={toggleUpvote} />

      {hasActions && (
        <div className="flex flex-wrap items-center gap-3" role="group" aria-label="Request actions">
          {permissions.canRevise && (
            <button type="button" onClick={() => setIsRevising((open) => !open)} aria-expanded={isRevising} className={neutralActionClass}>
              <PencilLine size={15} aria-hidden="true" />
              Propose revision
            </button>
          )}
          {permissions.canWithdraw && (
            <button type="button" onClick={() => setOpenDialog("withdraw")} disabled={isActionRunning} className={neutralActionClass}>
              <Undo2 size={15} aria-hidden="true" />
              Withdraw
            </button>
          )}
          {permissions.canReview && (
            <span className="flex flex-wrap gap-3 sm:ml-auto">
              <button type="button" onClick={() => setOpenDialog("approve")} disabled={isActionRunning} className={approveActionClass}>
                <CheckCircle2 size={15} aria-hidden="true" />
                Approve…
              </button>
              <button type="button" onClick={() => setOpenDialog("reject")} disabled={isActionRunning} className={rejectActionClass}>
                <Ban size={15} aria-hidden="true" />
                Reject…
              </button>
            </span>
          )}
        </div>
      )}

      {isRevising && permissions.canRevise && (
        <RevisionForm
          key={detail.revisions.length}
          detail={detail}
          isSubmitting={isActionRunning}
          onCancel={() => setIsRevising(false)}
          onSubmit={async (proposal) => {
            const saved = await runAction(() => addCorrectionRevision(detail.id, proposal), "Your revision was added.");
            if (saved) setIsRevising(false);
            return saved;
          }}
        />
      )}

      <section aria-labelledby="correction-trail-title" className="flex flex-col gap-4">
        <h2 id="correction-trail-title" className="text-lg font-semibold text-white">Discussion &amp; revisions</h2>
        {permissions.canPostMessage ? (
          <form onSubmit={postMessage} className="rounded-2xl border border-sky-200/10 bg-slate-900/60 p-5">
            <MessageField
              label="Add a message"
              required
              value={message}
              onChange={setMessage}
              maxLength={detail.maxMessageLength}
              placeholder="Share evidence, ask a question, or explain your view…"
              disabled={isActionRunning}
            />
            <div className="mt-1 flex justify-end">
              <button type="submit" disabled={isActionRunning || messageLength.isEmpty || messageLength.isOverLimit} className={`inline-flex items-center gap-2 ${dialogPrimaryButtonClass}`}>
                <Send size={14} aria-hidden="true" />
                Post message
              </button>
            </div>
          </form>
        ) : (
          <p className="rounded-xl border border-dashed border-sky-200/15 px-4 py-3 text-sm text-slate-400">
            This request is closed, so the discussion is read-only.
          </p>
        )}
        <CorrectionTrail
          detail={detail}
          items={trail}
          now={now}
          isActionRunning={isActionRunning}
          onSetFixCandidate={(revisionNumber) => runAction(() => setCorrectionFixCandidate(detail.id, revisionNumber), `Revision ${revisionNumber} is now the fix candidate.`)}
          onClearFixCandidate={() => runAction(() => clearCorrectionFixCandidate(detail.id), "The fix candidate was cleared.")}
        />
      </section>

      {openDialog === "approve" && (
        <ApproveDialog
          detail={detail}
          now={now}
          isSubmitting={isActionRunning}
          onClose={closeDialog}
          error={approveError}
          onApprove={async (revisionNumber, closingMessage) => {
            setApproveError(null);
            const approved = await runAction(
              () => approveCorrectionRequest(detail.id, revisionNumber, closingMessage.trim()),
              `Revision ${revisionNumber} was approved and applied to the market data.`,
              setApproveError,
            );
            // On failure (e.g. the stored data changed), the dialog stays open with the server's message.
            if (approved) closeDialog();
          }}
        />
      )}
      {openDialog === "reject" && (
        <RejectDialog
          detail={detail}
          isSubmitting={isActionRunning}
          onClose={closeDialog}
          onReject={async (reason) => {
            await runAction(() => rejectCorrectionRequest(detail.id, reason.trim()), "The request was rejected.");
            closeDialog();
          }}
        />
      )}
      {openDialog === "withdraw" && (
        <WithdrawDialog
          detail={detail}
          isSubmitting={isActionRunning}
          onClose={closeDialog}
          onWithdraw={async (closingMessage) => {
            await runAction(() => withdrawCorrectionRequest(detail.id, closingMessage.trim()), "Your request was withdrawn.");
            closeDialog();
          }}
        />
      )}
    </div>
  );
}
