"use client";

import { useEffect, useId, type ReactNode } from "react";
import { X } from "lucide-react";

/** Shared look of the data correction dialogs, following CreateWatchlistDialog: backdrop click and Escape close it. */
export function CorrectionDialog({
  title,
  description,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className={`flex max-h-[calc(100vh-2rem)] w-full flex-col rounded-2xl border border-sky-200/15 bg-slate-900 shadow-2xl shadow-slate-950/60 ${wide ? "max-w-2xl" : "max-w-md"}`}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6">
          <div>
            <h2 id={titleId} className="text-lg font-semibold text-white">{title}</h2>
            {description && <p id={descriptionId} className="mt-1 text-sm text-slate-400">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto px-6 pb-6 pt-5">{children}</div>
      </div>
    </div>
  );
}

export const dialogCancelButtonClass =
  "rounded-lg border border-sky-200/15 px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:border-sky-300/40 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-50";

export const dialogPrimaryButtonClass =
  "rounded-lg bg-sky-400/20 px-4 py-2 text-sm font-semibold text-sky-200 transition-[background-color,box-shadow] hover:bg-sky-400/30 hover:shadow-[0_0_14px_rgba(56,189,248,0.35)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:shadow-none";

export const dialogDangerButtonClass =
  "rounded-lg bg-rose-400/20 px-4 py-2 text-sm font-semibold text-rose-100 transition-[background-color,box-shadow] hover:bg-rose-400/30 hover:shadow-[0_0_14px_rgba(251,113,133,0.35)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-300 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:shadow-none";
