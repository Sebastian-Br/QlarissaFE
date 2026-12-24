"use client";

import { Sparkles } from "lucide-react";

/** A sticky pill telling that the shown data is outdated; clicking it reloads (nothing is inserted automatically). */
export function NewActivityPill({ onRefresh }: { onRefresh: () => void }) {
  return (
    <div className="sticky top-4 z-40 mt-4 flex justify-center" role="status">
      <button
        type="button"
        onClick={onRefresh}
        className="inline-flex items-center gap-2 rounded-full border border-sky-300/50 bg-[#08243d] px-4 py-2 text-sm font-semibold text-sky-100 shadow-[0_0_22px_-4px_rgba(56,189,248,0.6)] transition-[background-color,box-shadow] hover:bg-sky-900/60 hover:shadow-[0_0_28px_-2px_rgba(56,189,248,0.7)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300"
      >
        <Sparkles size={15} aria-hidden="true" />
        New activity — refresh
      </button>
    </div>
  );
}
