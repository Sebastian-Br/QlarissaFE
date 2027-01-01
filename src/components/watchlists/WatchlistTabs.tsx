import { useEffect, useRef } from "react";
import Link from "next/link";
import { Pin, Plus } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { watchlistKind } from "@/lib/watchlistPage";
import type { WatchlistMinimal } from "@/models/WatchlistMinimal";

export const tooltipClass = "max-w-72 border border-sky-200/15 bg-slate-800 text-slate-100 shadow-xl";

export function WatchlistKindBadge({ watchlist }: { watchlist: Pick<WatchlistMinimal, "isPrimary" | "isSecondary"> }) {
  const kind = watchlistKind(watchlist);
  if (kind === "default") return null;
  return (
    <span
      className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
        kind === "primary" ? "bg-sky-400/15 text-sky-200" : "bg-violet-400/15 text-violet-200"
      }`}
    >
      {kind === "primary" ? "Primary" : "Secondary"}
    </span>
  );
}

/** Horizontally scrolling tabs, one link per watchlist (each tab has its own URL), plus a tab to create a watchlist. */
export function WatchlistTabs({
  watchlists,
  activeId,
  onCreate,
}: {
  watchlists: readonly WatchlistMinimal[];
  activeId: number | null;
  onCreate: () => void;
}) {
  const activeRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [activeId]);

  return (
    <nav aria-label="Watchlists" className="relative mt-8">
      <ul className="watchlist-tabs flex snap-x items-end gap-1 overflow-x-auto border-b border-sky-100/10 pb-px [scrollbar-width:thin]">
        {watchlists.map((watchlist) => {
          const isActive = watchlist.id === activeId;
          return (
            <li key={watchlist.id} className="shrink-0 snap-start">
              <Link
                ref={isActive ? activeRef : undefined}
                href={`/watchlists/${watchlist.id}`}
                aria-current={isActive ? "page" : undefined}
                className={`group relative -mb-px flex h-11 max-w-64 items-center gap-2 rounded-t-xl border px-4 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-400 ${
                  isActive
                    ? "border-sky-200/15 border-b-[#02182c] bg-slate-900/70 text-white"
                    : "border-transparent text-slate-400 hover:bg-slate-900/40 hover:text-slate-100"
                }`}
              >
                {isActive && (
                  <span aria-hidden="true" className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-sky-300 shadow-[0_0_10px_rgba(125,211,252,0.8)]" />
                )}
                {watchlist.isPinned && (
                  <Pin size={13} aria-label="Pinned" className={isActive ? "shrink-0 text-sky-300" : "shrink-0 text-slate-500"} fill="currentColor" />
                )}
                <span className="truncate">{watchlist.name}</span>
                <WatchlistKindBadge watchlist={watchlist} />
              </Link>
            </li>
          );
        })}
        <li className="shrink-0 snap-start">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onCreate}
                aria-label="Create watchlist"
                className="mb-1 ml-1 grid h-9 w-9 place-items-center rounded-lg text-slate-400 transition-all hover:bg-sky-400/15 hover:text-sky-200 hover:shadow-[0_0_14px_-4px_rgba(56,189,248,0.8)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                <Plus size={18} aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top" showArrow={false} className={tooltipClass}>
              Create watchlist
            </TooltipContent>
          </Tooltip>
        </li>
      </ul>
    </nav>
  );
}
