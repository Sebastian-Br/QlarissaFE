import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, X } from "lucide-react";
import MovementSignal from "@/components/MovementSignal";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatWatchlistPrice } from "@/lib/currency";
import { formatSignedPercent, nextWatchlistRowSort, type WatchlistRow, type WatchlistRowSort } from "@/lib/watchlistPage";
import { tooltipClass } from "./WatchlistTabs";

const SORT_LABELS: Record<WatchlistRowSort, string> = {
  name: "Sorted by name",
  riseFirst: "Sorted by rise",
  fallFirst: "Sorted by fall",
};

function SortIcon({ sort }: { sort: WatchlistRowSort }) {
  if (sort === "riseFirst") return <ArrowDown size={14} aria-hidden="true" />;
  if (sort === "fallFirst") return <ArrowUp size={14} aria-hidden="true" />;
  return <ArrowUpDown size={14} aria-hidden="true" />;
}

const disabledCellClass = "bg-slate-950/40 text-slate-700";

function DisabledValue() {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">Live prices are off</span>
    </>
  );
}

/**
 * The watched securities: name, symbol, reference close, live price and the sortable rise/fall against the reference
 * close. Without live prices the last two columns are disabled.
 */
export function WatchlistSecurityTable({
  rows,
  live,
  trackedDays,
  sort,
  onSortChange,
  removingId,
  onRemove,
  onDisabledHoverChange,
}: {
  rows: readonly WatchlistRow[];
  live: boolean;
  trackedDays: number;
  sort: WatchlistRowSort;
  onSortChange: (sort: WatchlistRowSort) => void;
  removingId: number | null;
  onRemove: (row: WatchlistRow) => void;
  onDisabledHoverChange: (hovering: boolean) => void;
}) {
  const referenceLabel = trackedDays === 1 ? "Previous close" : `Close ${trackedDays} trading days ago`;
  const activeSort = live ? sort : "name";
  const ariaSort = activeSort === "name" ? undefined : activeSort === "riseFirst" ? "descending" : "ascending";
  const liveHeaderClass = `px-3 py-3 text-right font-semibold transition-colors duration-300 ${live ? "" : disabledCellClass}`;

  return (
    <div
      data-live-table
      onPointerOver={(event) => {
        if (event.pointerType === "touch") return;
        onDisabledHoverChange((event.target as Element).closest("[data-disabled-column]") !== null);
      }}
      onPointerLeave={() => onDisabledHoverChange(false)}
      className="overflow-x-auto rounded-2xl border border-sky-200/10 bg-slate-900/50 shadow-xl shadow-slate-950/20"
    >
      {/* Fixed layout: the column widths must not depend on the values, which change with the live-price toggle. */}
      <table className="w-full min-w-[700px] table-fixed border-collapse text-left text-sm">
        <colgroup>
          <col />
          <col className="w-44 lg:w-[20%]" />
          <col className="w-36 lg:w-[18%]" />
          <col className="w-32 lg:w-[16%]" />
          <col className="w-14" />
        </colgroup>
        <thead>
          <tr className="border-b border-sky-100/10 text-xs uppercase tracking-wider text-slate-500">
            <th scope="col" className="px-5 py-3 font-semibold">Security</th>
            <th scope="col" className="px-3 py-3 text-right font-semibold">
              <Tooltip>
                <TooltipTrigger asChild>
                  <span tabIndex={0} className="cursor-help rounded underline decoration-dotted decoration-slate-600 underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400">
                    Reference close
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" className={tooltipClass}>
                  {referenceLabel}, the base of the watchlist&apos;s rise/fall.
                </TooltipContent>
              </Tooltip>
            </th>
            <th scope="col" data-live-column data-disabled-column={live ? undefined : ""} aria-disabled={!live} className={liveHeaderClass}>
              <span data-live-label>Live</span>
            </th>
            <th scope="col" data-live-column data-disabled-column={live ? undefined : ""} aria-disabled={!live} aria-sort={ariaSort} className={liveHeaderClass}>
              <button
                type="button"
                data-live-label
                disabled={!live}
                onClick={() => onSortChange(nextWatchlistRowSort(sort))}
                aria-label={live ? `Rise/fall, ${SORT_LABELS[sort].toLowerCase()}; change sorting` : "Rise/fall, live prices are off"}
                className={`ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1 uppercase tracking-wider transition-colors enabled:hover:bg-slate-800 enabled:hover:text-slate-200 enabled:active:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  activeSort === "name" ? "" : "bg-sky-400/10 text-sky-200"
                }`}
              >
                Rise/fall
                <SortIcon sort={activeSort} />
              </button>
            </th>
            <th scope="col" className="px-3 py-3"><span className="sr-only">Remove</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.securityId} className="group border-b border-sky-100/5 transition-colors last:border-b-0 hover:bg-slate-800/40">
              <td className="px-5 py-3">
                <Link
                  href={`/security/${row.securityId}`}
                  className="block rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                >
                  <span className="block truncate font-medium text-slate-100 group-hover:text-white">{row.name}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">{row.symbol}</span>
                </Link>
              </td>
              <td className="px-3 py-3 text-right tabular-nums text-slate-300">
                {row.referenceClose > 0 ? formatWatchlistPrice(row.referenceClose, row.currencySymbol) : "—"}
              </td>
              <td data-disabled-column={live ? undefined : ""} className={`px-3 py-3 text-right tabular-nums transition-colors duration-300 ${live ? "text-slate-100" : disabledCellClass}`}>
                {!live ? (
                  <DisabledValue />
                ) : row.livePrice !== null ? (
                  formatWatchlistPrice(row.livePrice, row.currencySymbol)
                ) : (
                  <span className="text-slate-600">waiting…</span>
                )}
              </td>
              <td data-disabled-column={live ? undefined : ""} className={`px-3 py-3 transition-colors duration-300 ${live ? "" : disabledCellClass}`}>
                <div className="flex justify-end">
                  {!live ? (
                    <DisabledValue />
                  ) : row.change !== null ? (
                    <MovementSignal mover={{ symbol: row.symbol, change: row.change }} label={formatSignedPercent(row.change)} />
                  ) : (
                    <span className="text-slate-600">—</span>
                  )}
                </div>
              </td>
              <td className="px-3 py-3 text-right">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => onRemove(row)}
                      disabled={removingId !== null}
                      aria-label={`Remove ${row.name} from this watchlist`}
                      className="grid h-8 w-8 place-items-center rounded-lg text-slate-600 opacity-60 transition-all hover:bg-rose-500/15 hover:text-rose-200 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-300 group-hover:opacity-100 disabled:cursor-not-allowed"
                    >
                      {removingId === row.securityId ? (
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-rose-300 border-t-transparent" />
                      ) : (
                        <X size={16} aria-hidden="true" />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="left" showArrow={false} className={tooltipClass}>
                    Remove from watchlist
                  </TooltipContent>
                </Tooltip>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
