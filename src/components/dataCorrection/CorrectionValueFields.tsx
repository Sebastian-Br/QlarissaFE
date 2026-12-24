"use client";

import { useId } from "react";
import { correctionFields, type RevisionDraft } from "@/lib/dataCorrectionDetail";
import { correctionActionTitle } from "@/lib/dataCorrectionList";
import type { CorrectionKind, CorrectionOperation } from "@/models/DataCorrection";

export const todayUtc = () => new Date().toISOString().slice(0, 10);

const inputClass =
  "w-full rounded-lg border bg-slate-950/80 px-3 py-2 text-sm text-white tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 [color-scheme:dark]";

const choiceClass = (isSelected: boolean) =>
  `flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-sky-400 ${
    isSelected ? "border-sky-300 bg-sky-400/15 text-sky-100" : "border-sky-200/15 text-slate-300 hover:border-sky-300/40"
  }`;

/** A radio group styled like the correction forms' choices. */
export function CorrectionChoiceGroup<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  disabled = false,
}: {
  name: string;
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled}>
      <legend className="text-sm text-slate-400">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={option.value} className={choiceClass(value === option.value)}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="accent-sky-300"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The operation choice of a proposal, labeled like "Correct split" or "Add missing split". */
export function OperationChoice({
  name,
  kind,
  operations,
  value,
  onChange,
  disabled = false,
}: {
  name: string;
  kind: CorrectionKind;
  operations: readonly CorrectionOperation[];
  value: CorrectionOperation;
  onChange: (operation: CorrectionOperation) => void;
  disabled?: boolean;
}) {
  return (
    <CorrectionChoiceGroup
      name={name}
      legend="Suggested change"
      options={operations.map((operation) => ({ value: operation, label: correctionActionTitle(kind, operation) }))}
      value={value}
      onChange={onChange}
      disabled={disabled}
    />
  );
}

/**
 * The errors of a correction form that are not shown at a single field, announced to screen readers. Field errors only
 * add a hint to the highlighted fields.
 */
export function CorrectionFormErrors({
  fieldErrors,
  formErrors,
}: {
  fieldErrors: Readonly<Record<string, string>>;
  formErrors: readonly string[];
}) {
  const messages = [
    ...(Object.keys(fieldErrors).length > 0 ? ["Please correct the highlighted values."] : []),
    ...formErrors,
  ];
  if (messages.length === 0) return null;
  return (
    <ul role="alert" className="list-inside list-disc space-y-1 text-sm text-rose-300">
      {messages.map((message) => <li key={message}>{message}</li>)}
    </ul>
  );
}

/**
 * The proposed values of a data point, or a note that a deletion needs none. Dates use date pickers; prices, amounts and
 * ratios are plain decimal text inputs (no stepping spinners), parsed with full precision when the form is submitted.
 * Field errors are shown below their input.
 */
export function CorrectionValueFields({
  kind,
  operation,
  draft,
  onChange,
  fieldErrors = {},
  disabled = false,
  compact = false,
}: {
  kind: CorrectionKind;
  operation: CorrectionOperation;
  draft: RevisionDraft;
  onChange: (draft: RevisionDraft) => void;
  fieldErrors?: Readonly<Record<string, string>>;
  disabled?: boolean;
  compact?: boolean;
}) {
  const fieldsId = useId();
  if (operation === "delete") {
    return (
      <p className="rounded-lg border border-rose-300/20 bg-rose-400/5 px-4 py-3 text-sm text-rose-100/90">
        This proposes removing the data point. No values are needed.
      </p>
    );
  }
  return (
    <fieldset className={`grid gap-4 sm:grid-cols-2 ${compact ? "" : "lg:grid-cols-3"}`} disabled={disabled}>
      <legend className="sr-only">Proposed values</legend>
      {correctionFields[kind].map((field) => {
        const error = fieldErrors[field.key];
        const errorId = `${fieldsId}-${field.key}-error`;
        const hintId = `${fieldsId}-${field.key}-hint`;
        const hint = field.type === "ratio" ? "New : old shares, e.g. 2:1, or 1:10 for a reverse split." : null;
        const describedBy = error ? errorId : hint ? hintId : undefined;
        return (
          <label key={field.key} className="flex flex-col gap-1.5 text-sm text-slate-400">
            {field.label}
            <input
              type={field.type === "date" ? "date" : "text"}
              max={field.type === "date" ? todayUtc() : undefined}
              inputMode={field.type === "number" ? "decimal" : undefined}
              autoComplete="off"
              spellCheck={false}
              placeholder={field.type === "number" ? "0.00" : field.type === "ratio" ? "2:1" : undefined}
              value={draft[field.key] ?? ""}
              onChange={(event) => onChange({ ...draft, [field.key]: event.target.value })}
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy}
              className={`${inputClass} ${
                error
                  ? "border-rose-400/70 hover:border-rose-300 focus-visible:border-rose-300 focus-visible:ring-rose-300"
                  : "border-sky-200/15 hover:border-sky-300/40 focus-visible:border-sky-300 focus-visible:ring-sky-300"
              }`}
            />
            {error ? (
              <span id={errorId} className="text-xs text-rose-300">
                {error}
              </span>
            ) : hint && (
              <span id={hintId} className="text-xs text-slate-500">
                {hint}
              </span>
            )}
          </label>
        );
      })}
    </fieldset>
  );
}