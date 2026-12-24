"use client";

import { useId } from "react";
import { measureMessage } from "@/lib/dataCorrectionDetail";

/**
 * A textarea with a live character counter against the server's limit (counted after trimming, like the server).
 * The counter turns amber near the limit and red above it.
 */
export function MessageField({
  label,
  value,
  onChange,
  maxLength,
  placeholder,
  disabled = false,
  required = false,
  rows = 3,
  autoFocus = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  rows?: number;
  autoFocus?: boolean;
}) {
  const fieldId = useId();
  const counterId = useId();
  const { length, isOverLimit, remaining } = measureMessage(value, maxLength);
  const isNearLimit = !isOverLimit && remaining <= Math.max(20, Math.round(maxLength * 0.1));

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={fieldId} className="text-sm text-slate-400">
        {label}
        {!required && <span className="text-slate-500"> (optional)</span>}
      </label>
      <textarea
        id={fieldId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={rows}
        disabled={disabled}
        placeholder={placeholder}
        autoFocus={autoFocus}
        aria-describedby={counterId}
        aria-invalid={isOverLimit || undefined}
        className={`w-full resize-y rounded-xl border bg-slate-950/80 px-3 py-2 text-sm leading-relaxed text-white transition-colors placeholder:text-slate-500 hover:border-sky-300/40 focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${
          isOverLimit ? "border-rose-400/60 focus-visible:ring-rose-300" : "border-sky-200/15 focus-visible:border-sky-300 focus-visible:ring-sky-300"
        }`}
      />
      <p
        id={counterId}
        className={`self-end !text-xs tabular-nums ${isOverLimit ? "font-semibold text-rose-300" : isNearLimit ? "text-amber-300" : "text-slate-500"}`}
      >
        <span className="sr-only">Characters used: </span>
        {length} / {maxLength}
        {isOverLimit && <span role="status"> · {-remaining} too many</span>}
      </p>
    </div>
  );
}
