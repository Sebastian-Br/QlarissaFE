"use client";

import { useMemo, useState } from "react";
import { Inbox, Info, RefreshCw, ShieldCheck } from "lucide-react";
import { CorrectionGroupTabs, correctionPanelId, correctionTabId } from "@/components/dataCorrection/CorrectionGroupTabs";
import { CorrectionRequestCard } from "@/components/dataCorrection/CorrectionRequestCard";
import { CorrectionsPageHeader } from "@/components/dataCorrection/CorrectionsPageHeader";
import { NewActivityPill } from "@/components/dataCorrection/NewActivityPill";
import { useCorrectionRequests } from "@/hooks/useCorrectionRequests";
import { useDataCorrectionUpdates } from "@/hooks/useDataCorrectionUpdates";
import { useNow } from "@/hooks/useNow";
import { groupCorrectionRequests, type CorrectionGroup } from "@/lib/dataCorrectionList";

const emptyGroupTexts: Record<CorrectionGroup, string> = {
  pending: "No open requests right now. Report incorrect data from a security's price or dividend chart.",
  approved: "No request has been approved yet.",
  rejected: "No request has been rejected.",
  withdrawn: "No request has been withdrawn.",
};

const outlineButtonClass =
  "inline-flex items-center gap-2 rounded-lg border border-sky-400 px-4 py-2 text-sm font-semibold text-sky-200 transition-[background-color,box-shadow] hover:bg-sky-400/10 hover:shadow-[0_0_14px_rgba(56,189,248,0.35)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-wait disabled:opacity-60";

/** The overview of all data correction requests, grouped by status. */
export default function DataCorrections() {
  const { requests, isLoading, loadError, upvoteError, pendingUpvoteIds, reload, toggleUpvote, hasNewActivity } =
    useCorrectionRequests();
  const { updatedOwnRequestIds, unseenPendingRequestIds } = useDataCorrectionUpdates();
  const now = useNow();
  const [selectedGroup, setSelectedGroup] = useState<CorrectionGroup>("pending");
  const groups = useMemo(
    () => groupCorrectionRequests(requests ?? [], updatedOwnRequestIds, unseenPendingRequestIds),
    [requests, updatedOwnRequestIds, unseenPendingRequestIds],
  );
  const visibleRequests = groups[selectedGroup];

  return (
    <main className="min-h-screen bg-[#02182c] text-slate-100">
      <div className="mx-auto w-full max-w-[1500px] px-5 pb-12 pt-6 sm:px-8 lg:px-12">
        <CorrectionsPageHeader />

        {hasNewActivity && <NewActivityPill onRefresh={reload} />}

        <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-3 text-2xl font-semibold text-white">
              <ShieldCheck className="text-sky-300" size={24} aria-hidden="true" />
              Data corrections
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-400">
              Requests to correct daily prices, dividend payouts and splits. Upvote the ones you can confirm; reviewers decide
              on them.
            </p>
          </div>
          {requests && (
            <button type="button" onClick={reload} disabled={isLoading} className={outlineButtonClass}>
              <RefreshCw size={15} aria-hidden="true" className={isLoading ? "motion-safe:animate-spin" : ""} />
              Refresh
            </button>
          )}
        </div>

        {!requests && isLoading && (
          <div className="grid min-h-[50vh] place-items-center" role="status">
            <div className="text-center">
              <RefreshCw className="mx-auto text-sky-300 motion-safe:animate-spin" size={26} aria-hidden="true" />
              <p className="mt-4 text-slate-400">Loading requests…</p>
            </div>
          </div>
        )}

        {!requests && !isLoading && loadError && (
          <div role="alert" className="mx-auto mt-12 max-w-xl rounded-xl border border-rose-400/40 bg-rose-950/30 p-6 text-center">
            <Info className="mx-auto text-rose-300" size={26} aria-hidden="true" />
            <h2 className="mt-3 text-lg font-semibold text-white">Requests unavailable</h2>
            <p className="mt-2 text-sm text-slate-300">{loadError}</p>
            <button type="button" onClick={reload} className={`mt-4 ${outlineButtonClass}`}>
              <RefreshCw size={15} aria-hidden="true" />
              Try again
            </button>
          </div>
        )}

        {requests && (
          <section className="mt-6" aria-label="Data correction requests">
            {loadError && (
              <p role="alert" className="mb-4 rounded-lg border border-rose-400/30 bg-rose-950/20 px-4 py-2 text-sm text-rose-200">
                {loadError} Showing the last loaded requests.
              </p>
            )}
            <CorrectionGroupTabs groups={groups} selected={selectedGroup} onSelect={setSelectedGroup} />
            <div
              role="tabpanel"
              id={correctionPanelId(selectedGroup)}
              aria-labelledby={correctionTabId(selectedGroup)}
              className="mt-5"
            >
              {visibleRequests.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-sky-200/15 bg-slate-900/40 px-6 py-14 text-center">
                  <Inbox className="mx-auto text-slate-500" size={26} aria-hidden="true" />
                  <p className="mx-auto mt-3 max-w-md text-sm text-slate-400">{emptyGroupTexts[selectedGroup]}</p>
                </div>
              ) : (
                <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {visibleRequests.map((request) => (
                    <li key={request.id} className="flex [&>article]:w-full">
                      <CorrectionRequestCard
                        request={request}
                        now={now}
                        muted={selectedGroup === "withdrawn"}
                        isUpvotePending={pendingUpvoteIds.has(request.id)}
                        upvoteError={upvoteError?.requestId === request.id ? upvoteError.message : null}
                        onToggleUpvote={toggleUpvote}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
