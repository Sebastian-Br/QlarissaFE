"use client";

import { useId, useState, type FormEvent } from "react";
import {
  allowedOperations,
  currentProposal,
  draftFromDataPoint,
  parseRevisionDraft,
  withoutEditedFieldErrors,
  type RevisionDraft,
} from "@/lib/dataCorrectionDetail";
import { storedDateRevisionError } from "@/lib/dataCorrectionReport";
import type { CorrectionOperation, CorrectionRequestDetail, CorrectionRevisionProposal } from "@/models/DataCorrection";
import { CorrectionFormErrors, CorrectionValueFields, OperationChoice, todayUtc } from "../CorrectionValueFields";
import { dialogCancelButtonClass, dialogPrimaryButtonClass } from "./CorrectionDialog";

/**
 * Proposes a new revision of the fix. Prefilled from the latest revision (or the original for a deletion); the
 * operations follow the rules: missing data can only be added, existing data updated or deleted.
 */
export function RevisionForm({
  detail,
  isSubmitting,
  onSubmit,
  onCancel,
}: {
  detail: CorrectionRequestDetail;
  isSubmitting: boolean;
  onSubmit: (proposal: CorrectionRevisionProposal) => Promise<boolean>;
  onCancel: () => void;
}) {
  const formId = useId();
  const latest = currentProposal(detail);
  const operations = allowedOperations(detail.original !== null);
  const [operation, setOperation] = useState<CorrectionOperation>(
    latest && operations.includes(latest.operation) ? latest.operation : operations[0],
  );
  const [draft, setDraft] = useState<RevisionDraft>(() =>
    draftFromDataPoint(detail.kind, latest?.proposedData ?? detail.original, detail.dataPointDate),
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const storedDateErrorOf = (proposal: CorrectionRevisionProposal) =>
    storedDateRevisionError(proposal, detail.storedDataPointDates);

  const changeDraft = (next: RevisionDraft) => {
    setFieldErrors((current) => withoutEditedFieldErrors(current, draft, next));
    setDraft(next);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = parseRevisionDraft(detail.kind, operation, draft, detail.original, todayUtc());
    const storedDateError = parsed.ok ? storedDateErrorOf(parsed.proposal) : null;
    if (!parsed.ok || storedDateError) {
      setFieldErrors(parsed.ok ? storedDateError ?? {} : parsed.fieldErrors);
      setFormErrors(parsed.ok ? [] : parsed.formErrors);
      return;
    }
    setFieldErrors({});
    setFormErrors([]);
    await onSubmit(parsed.proposal);
  };

  return (
    <form onSubmit={submit} aria-labelledby={`${formId}-title`} className="rounded-2xl border border-sky-300/25 bg-slate-900/70 p-6 shadow-[0_0_24px_-10px_rgba(56,189,248,0.5)]">
      <h2 id={`${formId}-title`} className="text-lg font-semibold text-white">Propose a revision</h2>
      <p className="mt-1 text-sm text-slate-400">
        Prefilled from {latest ? `revision ${latest.number}` : "the original"}. Saving adds a new revision; earlier ones stay in the trail.
      </p>

      <div className="mt-5">
        <OperationChoice
          name={`${formId}-operation`}
          kind={detail.kind}
          operations={operations}
          value={operation}
          onChange={setOperation}
          disabled={isSubmitting}
        />
      </div>

      <div className="mt-5">
        <CorrectionValueFields
          kind={detail.kind}
          operation={operation}
          draft={draft}
          onChange={changeDraft}
          fieldErrors={fieldErrors}
          disabled={isSubmitting}
        />
      </div>

      <div className="mt-4">
        <CorrectionFormErrors fieldErrors={fieldErrors} formErrors={formErrors} />
      </div>

      <div className="mt-6 flex justify-end gap-3">
        <button type="button" onClick={onCancel} disabled={isSubmitting} className={dialogCancelButtonClass}>Cancel</button>
        <button type="submit" disabled={isSubmitting} className={dialogPrimaryButtonClass}>
          {isSubmitting ? "Saving…" : "Propose revision"}
        </button>
      </div>
    </form>
  );
}
