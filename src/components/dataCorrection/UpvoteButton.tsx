"use client";

import { ArrowBigUp } from "lucide-react";

/** Upvote toggle with count. When upvoting is not possible, it is disabled and tells why. */
export function UpvoteButton({
  upvoteCount,
  hasUpvoted,
  unavailableReason,
  isPending,
  onToggle,
}: {
  upvoteCount: number;
  hasUpvoted: boolean;
  /** Why the user cannot upvote; null if they can. */
  unavailableReason: string | null;
  isPending: boolean;
  onToggle: () => void;
}) {
  const canToggle = unavailableReason === null;
  const countText = `${upvoteCount} ${upvoteCount === 1 ? "upvote" : "upvotes"}`;
  const label = unavailableReason
    ? `${countText}. ${unavailableReason}.`
    : `${hasUpvoted ? "Remove your upvote" : "Upvote"}. ${countText}.`;

  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={!canToggle || isPending}
      aria-pressed={canToggle ? hasUpvoted : undefined}
      aria-label={label}
      title={unavailableReason ?? (hasUpvoted ? "Remove your upvote" : "Upvote this request")}
      className={`relative z-10 inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-semibold transition-[color,background-color,border-color,box-shadow] duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed ${
        hasUpvoted ? "border-sky-300/50 bg-sky-400/15 text-sky-100" : "border-sky-200/15 bg-slate-900/60 text-slate-300"
      } ${
        canToggle
          ? "hover:border-sky-300/50 hover:bg-sky-400/20 hover:text-sky-100 hover:shadow-[0_0_14px_rgba(56,189,248,0.35)] active:bg-sky-400/25"
          : "opacity-60"
      } ${isPending ? "opacity-70" : ""}`}
    >
      <ArrowBigUp size={18} aria-hidden="true" fill={hasUpvoted ? "currentColor" : "none"} />
      {upvoteCount}
    </button>
  );
}
