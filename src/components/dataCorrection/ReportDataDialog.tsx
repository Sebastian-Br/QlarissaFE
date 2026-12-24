"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { createCorrectionRequest, DataCorrectionApiError } from "@/api/dataCorrectionApi";
import { requestDataCorrectionUpdatesRefresh } from "@/hooks/useDataCorrectionUpdates";
import { useCorrectionMessageLimit } from "@/hooks/useCorrectionMessageLimit";
import {
  allowedOperations,
  correctionFields,
  draftFromDataPoint,
  formatSplitRatio,
  measureMessage,
  withoutEditedFieldErrors,
  type CorrectionField,
  type RevisionDraft,
} from "@/lib/dataCorrectionDetail";
import { buildNewCorrectionRequest, reportTargetLabel, type CorrectionReportTarget } from "@/lib/dataCorrectionReport";
import { formatDate, numberFormatter } from "@/lib/formatting";
import type { CorrectionOperation } from "@/models/DataCorrection";
import { CorrectionChoiceGroup, CorrectionFormErrors, CorrectionValueFields, OperationChoice, todayUtc } from "./CorrectionValueFields";
import { CorrectionDialog, dialogCancelButtonClass, dialogPrimaryButtonClass } from "./detail/CorrectionDialog";
import { MessageField } from "./detail/MessageField";

interface ReportForm {
  operation: CorrectionOperation;
  draft: RevisionDraft;
}

const initialForm = (target: CorrectionReportTarget): ReportForm => ({
  operation: allowedOperations(target.original !== null)[0],
  draft: draftFromDataPoint(target.kind, target.original, target.date),
});

/** "daily price", "dividend payout" or "split". */
const kindName = (target: CorrectionReportTarget) => reportTargetLabel(target).replace(/^Missing /, "").toLowerCase();

const formatFieldValue = (type: CorrectionField["type"], value: unknown) =>
  type === "date" ? formatDate(String(value)) : type === "ratio" ? formatSplitRatio(Number(value)) : numberFormatter.format(Number(value));

/**
 * Opens a data correction request for a data point selected in a chart: the user picks what is wrong (for example the
 * daily price or the split of the selected date), the suggested change and values, and explains it. On success the new
 * request opens.
 */
export function ReportDataDialog({
  securityId,
  securityName,
  targets,
  onClose,
}: {
  securityId: number;
  securityName: string;
  targets: readonly CorrectionReportTarget[];
  onClose: () => void;
}) {
  const formId = useId();
  const router = useRouter();
  const maxMessageLength = useCorrectionMessageLimit();
  const [targetIndex, setTargetIndex] = useState(0);
  const target = targets[targetIndex] ?? null;
  const [form, setForm] = useState<ReportForm | null>(() => (target ? initialForm(target) : null));
  const [explanation, setExplanation] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const message = measureMessage(explanation, maxMessageLength);

  const chooseTarget = (index: number) => {
    setTargetIndex(index);
    setForm(initialForm(targets[index]));
    setFieldErrors({});
    setFormErrors([]);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!target || !form) return;
    const built = buildNewCorrectionRequest({
      securityId,
      target,
      operation: form.operation,
      draft: form.draft,
      explanation,
      maxMessageLength,
      today: todayUtc(),
    });
    if (!built.ok) {
      setFieldErrors(built.fieldErrors);
      setFormErrors(built.formErrors);
      return;
    }
    setFieldErrors({});
    setFormErrors([]);
    setIsSubmitting(true);
    try {
      const id = await createCorrectionRequest(built.request);
      requestDataCorrectionUpdatesRefresh();
      router.push(`/corrections/${id}`);
    } catch (error) {
      setFormErrors([error instanceof DataCorrectionApiError ? error.message : "Unable to create the data correction request."]);
      setIsSubmitting(false);
    }
  };

  const title = target ? `Report data of ${formatDate(target.date)}` : "Report data";
  return (
    <CorrectionDialog
      title={title}
      description={<>Suggest a fix for {securityName}. Reviewers check the request before anything changes.</>}
      onClose={isSubmitting ? () => undefined : onClose}
      wide
    >
      {!target || !form ? (
        <div className="space-y-5">
          <p className="text-sm text-slate-300">
            There is no stored data point at this date to report yet. Live prices become reportable once they are stored.
          </p>
          <div className="flex justify-end">
            <button type="button" onClick={onClose} className={dialogCancelButtonClass}>Close</button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          {targets.length > 1 && (
            <CorrectionChoiceGroup
              name={`${formId}-target`}
              legend="What is wrong?"
              options={targets.map((candidate, index) => ({ value: String(index), label: reportTargetLabel(candidate) }))}
              value={String(targetIndex)}
              onChange={(value) => chooseTarget(Number(value))}
              disabled={isSubmitting}
            />
          )}

          <div className="rounded-xl border border-sky-200/10 bg-slate-950/50 px-4 py-3 text-sm">
            <p className="flex items-center gap-2 font-medium text-slate-200">
              <ShieldCheck size={15} aria-hidden="true" className="text-sky-300" />
              {target.original ? `Stored ${reportTargetLabel(target).toLowerCase()}` : `Propose a ${reportTargetLabel(target).toLowerCase()}`}
            </p>
            {target.original && (
              <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-slate-400">
                {correctionFields[target.kind].map((field) => (
                  <div key={field.key} className="flex gap-1.5">
                    <dt>{field.label}</dt>
                    <dd className="tabular-nums text-slate-100">
                      {formatFieldValue(field.type, (target.original as unknown as Record<string, unknown>)[field.key])}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {!target.original && (
              <p className="mt-1 text-slate-400">
                It starts at the selected date; you can change the date. Dates that already have a stored{" "}
                {kindName(target)} can only be corrected.
              </p>
            )}
          </div>

          <OperationChoice
            name={`${formId}-operation`}
            kind={target.kind}
            operations={allowedOperations(target.original !== null)}
            value={form.operation}
            onChange={(operation) => setForm({ ...form, operation })}
            disabled={isSubmitting}
          />

          <CorrectionValueFields
            kind={target.kind}
            operation={form.operation}
            draft={form.draft}
            onChange={(draft) => {
              setFieldErrors((current) => withoutEditedFieldErrors(current, form.draft, draft));
              setForm({ ...form, draft });
            }}
            fieldErrors={fieldErrors}
            disabled={isSubmitting}
            compact
          />

          <MessageField
            label="Explanation"
            value={explanation}
            onChange={setExplanation}
            maxLength={maxMessageLength}
            placeholder="What is wrong, and where can reviewers verify the correct value?"
            disabled={isSubmitting}
            required
            rows={4}
          />

          <CorrectionFormErrors fieldErrors={fieldErrors} formErrors={formErrors} />

          <div className="flex justify-end gap-3">
            <button type="button" onClick={onClose} disabled={isSubmitting} className={dialogCancelButtonClass}>Cancel</button>
            <button type="submit" disabled={isSubmitting || message.isEmpty || message.isOverLimit} className={dialogPrimaryButtonClass}>
              {isSubmitting ? "Sending…" : "Send request"}
            </button>
          </div>
        </form>
      )}
    </CorrectionDialog>
  );
}
