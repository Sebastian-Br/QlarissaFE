import { useState, type FormEvent } from "react";
import { Pin, Trash2 } from "lucide-react";
import { updateWatchlist } from "@/api/watchlistApi";
import { IconToggleButton } from "@/components/security/watchlist/IconToggleButton";
import { trackedDurationHelpText } from "@/components/security/watchlist/trackedDurationHelp";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  validateWatchlistEdit,
  WATCHLIST_KINDS,
  watchlistHoldingKind,
  watchlistKind,
  watchlistKindFlags,
  watchlistKindLabel,
  type WatchlistKind,
} from "@/lib/watchlistPage";
import type { WatchlistMinimal } from "@/models/WatchlistMinimal";
import { tooltipClass } from "./WatchlistTabs";

const inputClass =
  "rounded-lg border border-sky-200/15 bg-slate-950 px-3 py-2 text-white transition-colors hover:border-sky-300/40 focus-visible:border-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-rose-400/70";

/** Edits the name, tracked period, type and pinned state of a watchlist; also offers deleting it. */
export function WatchlistSettingsPanel({
  watchlist,
  watchlists,
  onSaved,
  onCancel,
  onDelete,
}: {
  watchlist: WatchlistMinimal;
  watchlists: readonly WatchlistMinimal[];
  onSaved: (watchlist: WatchlistMinimal) => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(watchlist.name);
  const [trackedDaysText, setTrackedDaysText] = useState(String(watchlist.trackedChangeDurationTradingDays));
  const [kind, setKind] = useState<WatchlistKind>(watchlistKind(watchlist));
  const [isPinned, setIsPinned] = useState(watchlist.isPinned);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const validation = validateWatchlistEdit({ name, trackedDaysText });
  const nameError = submitted && !validation.ok ? validation.nameError : undefined;
  const trackedDaysError = submitted && !validation.ok ? validation.trackedDaysError : undefined;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (!validation.ok) return;
    setSaving(true);
    setServerError(null);
    try {
      const saved = await updateWatchlist({
        id: watchlist.id,
        name: validation.name,
        trackedChangeDurationTradingDays: validation.trackedDays,
        isPinned,
        ...watchlistKindFlags(kind),
      });
      onSaved(saved);
    } catch (cause) {
      setServerError(cause instanceof Error && cause.message ? cause.message : "Unable to update watchlist.");
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={`Edit ${watchlist.name}`}
      className="mt-5 rounded-2xl border border-sky-300/25 bg-slate-900/70 p-5 shadow-[0_0_30px_-18px_rgba(56,189,248,0.9)]"
    >
      <div className="grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <label className="flex flex-col gap-2 text-sm text-slate-400">
          Name
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={saving}
            autoFocus
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? "watchlist-name-error" : undefined}
            className={inputClass}
          />
          {nameError && <span id="watchlist-name-error" className="text-xs text-rose-300">{nameError}</span>}
        </label>
        <label className="flex flex-col gap-2 text-sm text-slate-400">
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="w-fit cursor-help underline decoration-dotted decoration-slate-500 underline-offset-4">
                Tracked period (trading days)
              </span>
            </TooltipTrigger>
            <TooltipContent side="top" className={tooltipClass}>{trackedDurationHelpText}</TooltipContent>
          </Tooltip>
          <input
            type="text"
            inputMode="numeric"
            value={trackedDaysText}
            onChange={(event) => setTrackedDaysText(event.target.value)}
            disabled={saving}
            aria-invalid={trackedDaysError ? true : undefined}
            aria-describedby={trackedDaysError ? "watchlist-days-error" : undefined}
            className={`${inputClass} w-32`}
          />
          {trackedDaysError && <span id="watchlist-days-error" className="text-xs text-rose-300">{trackedDaysError}</span>}
        </label>
      </div>

      <div className="mt-5 flex flex-wrap items-end justify-between gap-5">
        <fieldset className="flex flex-col gap-2 text-sm text-slate-400">
          <legend className="mb-2">Type</legend>
          <div className="flex flex-wrap gap-2">
            {WATCHLIST_KINDS.map((option) => {
              const holder = watchlistHoldingKind(watchlists, option, watchlist.id);
              const disabled = holder !== null;
              const label = (
                <label
                  className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 transition-colors ${
                    disabled
                      ? "cursor-not-allowed border-sky-200/10 text-slate-600"
                      : kind === option
                        ? "cursor-pointer border-sky-300 bg-sky-400/15 text-sky-200"
                        : "cursor-pointer border-sky-200/15 text-slate-300 hover:border-sky-300/40"
                  }`}
                >
                  <input
                    type="radio"
                    name="watchlist-kind"
                    value={option}
                    checked={kind === option}
                    disabled={disabled || saving}
                    onChange={() => setKind(option)}
                    className="accent-sky-300"
                  />
                  {watchlistKindLabel(option)}
                </label>
              );
              if (!holder) return <span key={option}>{label}</span>;
              return (
                <Tooltip key={option}>
                  <TooltipTrigger asChild>{label}</TooltipTrigger>
                  <TooltipContent side="top" className={tooltipClass}>
                    &ldquo;{holder.name}&rdquo; is already your {watchlistKindLabel(option).toLowerCase()} watchlist. Only one can
                    exist at a time.
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        </fieldset>
        <div className="flex items-center gap-3 text-sm text-slate-400">
          <span>Pin to dashboard</span>
          <IconToggleButton label="Pin watchlist" pressed={isPinned} disabled={saving} onClick={() => setIsPinned((pinned) => !pinned)}>
            <Pin size={16} fill={isPinned ? "currentColor" : "none"} aria-hidden="true" />
          </IconToggleButton>
        </div>
      </div>

      {serverError && (
        <p role="alert" className="mt-5 rounded-lg border border-rose-400/30 bg-rose-950/30 px-3 py-2 text-sm text-rose-200">
          {serverError}
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-sky-100/10 pt-5">
        <button
          type="button"
          onClick={onDelete}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg border border-rose-400/30 px-3 py-2 text-sm font-medium text-rose-200 transition-colors hover:bg-rose-500/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-300 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Trash2 size={15} aria-hidden="true" />
          Delete watchlist
        </button>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="rounded-lg border border-sky-200/15 px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:border-sky-300/40 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-sky-400/20 px-4 py-2 text-sm font-semibold text-sky-200 transition-colors hover:bg-sky-400/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
    </form>
  );
}
