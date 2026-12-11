"use client";

import { Check, LayoutDashboard, Sparkles, X } from "lucide-react";

const secondaryButton =
  "flex items-center gap-2 rounded-xl border border-sky-200/15 bg-slate-900/60 px-3 py-2 text-sm font-medium text-slate-200 transition-[background-color,border-color,box-shadow] duration-200 hover:border-sky-300/30 hover:bg-slate-800 hover:shadow-[0_0_12px_rgba(56,189,248,0.15)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 active:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-slate-900/60 disabled:hover:shadow-none";

export default function DashboardEditToolbar({
  editing,
  dirty,
  saveError,
  canEdit,
  instructionsId,
  onEdit,
  onCancel,
  onSave,
  onAutoArrange,
}: {
  editing: boolean;
  dirty: boolean;
  saveError: boolean;
  canEdit: boolean;
  instructionsId: string;
  onEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
  onAutoArrange: () => void;
}) {
  return (
    <div className="mb-4 flex min-h-10 flex-wrap items-center justify-end gap-3">
      {saveError && (
        <p role="alert" className="mr-auto rounded-lg border border-rose-300/20 bg-rose-400/10 px-3 py-2 text-xs text-rose-200">
          The layout could not be saved. Please try again.
        </p>
      )}
      {editing ? (
        <>
          <p id={instructionsId} className="sr-only">
            Drag watchlists to dock them to the borders or next to other elements. Use the arrow keys to nudge a focused
            watchlist (Shift for larger steps) and Escape to cancel a drag.
          </p>
          <p aria-hidden="true" className="mr-auto hidden min-w-0 truncate text-sm text-slate-400 md:block">
            Drag to dock · Arrow keys nudge (Shift for larger steps) · Esc cancels a drag
          </p>
          <button type="button" onClick={onAutoArrange} className={secondaryButton}>
            <Sparkles size={16} className="text-sky-300" /> Auto-arrange
          </button>
          <button type="button" onClick={onCancel} className={secondaryButton}>
            <X size={16} /> Cancel
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={!dirty}
            className="flex items-center gap-2 rounded-xl bg-sky-400 px-3 py-2 text-sm font-semibold text-slate-950 transition-[background-color,box-shadow] duration-200 hover:bg-sky-300 hover:shadow-[0_0_14px_rgba(56,189,248,0.45)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 active:bg-sky-500 disabled:cursor-not-allowed disabled:bg-sky-400/40 disabled:text-slate-900/70 disabled:shadow-none"
          >
            <Check size={16} /> Save layout
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={onEdit}
          disabled={!canEdit}
          title={canEdit ? undefined : "Pin a watchlist to customize the dashboard."}
          className={secondaryButton}
        >
          <LayoutDashboard size={16} className="text-sky-300" /> Customize layout
        </button>
      )}
    </div>
  );
}
