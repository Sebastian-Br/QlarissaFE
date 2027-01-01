"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { History, ListPlus, Pencil, Pin, Radio, RefreshCw } from "lucide-react";
import { getAllWatchlists, unwatchSecurity, updateWatchlist } from "@/api/watchlistApi";
import { AppHeader } from "@/components/AppHeader";
import { CreateWatchlistDialog } from "@/components/security/watchlist/CreateWatchlistDialog";
import { IconToggleButton } from "@/components/security/watchlist/IconToggleButton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AddSecurityPicker } from "@/components/watchlists/AddSecurityPicker";
import { DeleteWatchlistDialog } from "@/components/watchlists/DeleteWatchlistDialog";
import { LiveColumnTraces } from "@/components/watchlists/LiveColumnTraces";
import { WatchlistSecurityTable } from "@/components/watchlists/WatchlistSecurityTable";
import { WatchlistSettingsPanel } from "@/components/watchlists/WatchlistSettingsPanel";
import { tooltipClass, WatchlistKindBadge, WatchlistTabs } from "@/components/watchlists/WatchlistTabs";
import { useDeviceProfile, useDisplaySetting } from "@/hooks/useDisplaySetting";
import { useLivePriceSubscription } from "@/hooks/useLivePriceSubscription";
import {
  orderWatchlistTabs,
  parseWatchlistId,
  sortWatchlistRows,
  watchlistRows,
  watchlistSymbols,
  type WatchlistRow,
  type WatchlistRowSort,
} from "@/lib/watchlistPage";
import type { LivePrice } from "@/lib/livePrices";
import type { Watchlist } from "@/models/Watchlist";
import type { WatchlistMinimal } from "@/models/WatchlistMinimal";

const outlineButtonClass =
  "inline-flex items-center gap-2 rounded-xl border border-sky-200/15 px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-50";

function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback;
}

/** The icon-only live-price toggle; its meaning is only shown as a tooltip. */
function LivePricesToggle({
  enabled,
  connectionError,
  onChange,
  onHintChange,
}: {
  enabled: boolean;
  connectionError: boolean;
  onChange: (enabled: boolean) => void;
  onHintChange: (hinting: boolean) => void;
}) {
  const tooltip = enabled
    ? connectionError
      ? "Live prices are unavailable right now; reconnecting…"
      : "Live prices on: rise/fall over the tracked period updates live"
    : "Show live prices and rise/fall over the tracked period";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          data-live-source
          className="relative inline-flex"
          onPointerEnter={(event) => {
            if (event.pointerType !== "touch") onHintChange(true);
          }}
          onPointerLeave={() => onHintChange(false)}
          onFocus={(event) => {
            if (event.target.matches(":focus-visible")) onHintChange(true);
          }}
          onBlur={() => onHintChange(false)}
        >
          <IconToggleButton label="Live prices" pressed={enabled} onClick={() => onChange(!enabled)} className="p-2">
            <Radio size={20} aria-hidden="true" className={enabled && !connectionError ? "motion-safe:animate-pulse" : ""} />
          </IconToggleButton>
          {enabled && (
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute right-1 top-1 h-2 w-2 rounded-full ${
                connectionError ? "bg-amber-300" : "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]"
              }`}
            />
          )}
        </span>
      </TooltipTrigger>
      {/* Above while off, so it does not cover the traces running down to the table. */}
      <TooltipContent side={enabled ? "bottom" : "top"} showArrow={false} className={tooltipClass}>
        {tooltip}
      </TooltipContent>
    </Tooltip>
  );
}

function WatchlistContent({
  watchlist,
  watchlists,
  live,
  livePrices,
  connectionError,
  onLiveChange,
  onChanged,
  onDeleted,
}: {
  watchlist: Watchlist;
  watchlists: readonly WatchlistMinimal[];
  live: boolean;
  livePrices: ReadonlyMap<string, LivePrice>;
  connectionError: boolean;
  onLiveChange: (enabled: boolean) => void;
  onChanged: () => Promise<void>;
  onDeleted: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sort, setSort] = useState<WatchlistRowSort>("name");
  const [removingId, setRemovingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pinning, setPinning] = useState(false);
  const [liveHinted, setLiveHinted] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const rows = useMemo(
    () => sortWatchlistRows(watchlistRows(watchlist, livePrices), live ? sort : "name"),
    [watchlist, livePrices, live, sort],
  );
  const watchedSecurityIds = useMemo(
    () => new Set(watchlist.watchedSecurities.map((security) => security.securityId)),
    [watchlist],
  );
  const days = watchlist.trackedChangeDurationTradingDays;

  const togglePin = async () => {
    setPinning(true);
    setActionError(null);
    try {
      await updateWatchlist({ ...watchlist, isPinned: !watchlist.isPinned });
      await onChanged();
    } catch (cause) {
      setActionError(errorMessage(cause, "Unable to update watchlist."));
    } finally {
      setPinning(false);
    }
  };

  const remove = async (row: WatchlistRow) => {
    setRemovingId(row.securityId);
    setActionError(null);
    try {
      await unwatchSecurity(watchlist.id, row.securityId);
      await onChanged();
    } catch (cause) {
      setActionError(errorMessage(cause, "Unable to remove security from watchlist."));
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <section ref={sectionRef} aria-labelledby="watchlist-title" className="relative rounded-b-2xl rounded-tr-2xl pt-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 id="watchlist-title" className="min-w-0 truncate text-2xl font-semibold text-white">{watchlist.name}</h1>
            <WatchlistKindBadge watchlist={watchlist} />
          </div>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-slate-400">
            <History size={14} aria-hidden="true" />
            Tracks rise/fall over {days} trading {days === 1 ? "day" : "days"} · {watchlist.watchedSecurities.length}{" "}
            {watchlist.watchedSecurities.length === 1 ? "security" : "securities"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <LivePricesToggle enabled={live} connectionError={connectionError} onChange={onLiveChange} onHintChange={setLiveHinted} />
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <IconToggleButton
                  label={watchlist.isPinned ? "Unpin from dashboard" : "Pin to dashboard"}
                  pressed={watchlist.isPinned}
                  disabled={pinning}
                  onClick={togglePin}
                  className="p-2"
                >
                  <Pin size={19} fill={watchlist.isPinned ? "currentColor" : "none"} aria-hidden="true" />
                </IconToggleButton>
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom" showArrow={false} className={tooltipClass}>
              {watchlist.isPinned ? "Pinned to the dashboard" : "Pin to the dashboard"}
            </TooltipContent>
          </Tooltip>
          <button
            type="button"
            onClick={() => setEditing((current) => !current)}
            aria-expanded={editing}
            className={`${outlineButtonClass} ${editing ? "border-sky-300/50 bg-sky-400/10 text-sky-100" : ""}`}
          >
            <Pencil size={15} aria-hidden="true" />
            Edit
          </button>
        </div>
      </div>

      {editing && (
        <WatchlistSettingsPanel
          key={watchlist.id}
          watchlist={watchlist}
          watchlists={watchlists}
          onCancel={() => setEditing(false)}
          onDelete={() => setDeleting(true)}
          onSaved={async () => {
            await onChanged();
            setEditing(false);
          }}
        />
      )}

      {actionError && (
        <p role="alert" className="mt-5 rounded-lg border border-rose-400/30 bg-rose-950/30 px-3 py-2 text-sm text-rose-200">
          {actionError}
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <AddSecurityPicker watchlistId={watchlist.id} watchedSecurityIds={watchedSecurityIds} onAdded={onChanged} />
      </div>

      <div className="mt-4">
        {rows.length ? (
          <WatchlistSecurityTable
            rows={rows}
            live={live}
            trackedDays={days}
            sort={sort}
            onSortChange={setSort}
            removingId={removingId}
            onRemove={remove}
          />
        ) : (
          <div className="rounded-2xl border border-dashed border-sky-200/15 px-6 py-14 text-center">
            <ListPlus className="mx-auto text-sky-300/70" size={26} aria-hidden="true" />
            <p className="mt-3 font-medium text-slate-200">No securities in this watchlist yet</p>
            <p className="mt-1 text-sm text-slate-500">Use the search above to add one.</p>
          </div>
        )}
      </div>

      {!live && <LiveColumnTraces containerRef={sectionRef} active={liveHinted} />}

      {deleting && (
        <DeleteWatchlistDialog watchlist={watchlist} onClose={() => setDeleting(false)} onDeleted={onDeleted} />
      )}
    </section>
  );
}

/** The watchlist details page: one tab per watchlist (its own URL), viewing and editing the selected watchlist. */
export default function Watchlists() {
  const params = useParams<{ id?: string }>();
  const router = useRouter();
  const routeId = params.id;
  const selectedId = parseWatchlistId(routeId);
  const profile = useDeviceProfile();
  const [live, setLive] = useDisplaySetting(profile, "watchlists.livePrices");
  const [watchlists, setWatchlists] = useState<Watchlist[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    try {
      const loaded = await getAllWatchlists(signal);
      if (signal?.aborted) return;
      setWatchlists(loaded);
      setLoadError(null);
    } catch (cause) {
      if (signal?.aborted || (cause instanceof DOMException && cause.name === "AbortError")) return;
      setLoadError(errorMessage(cause, "Unable to load watchlists."));
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const ordered = useMemo(() => orderWatchlistTabs(watchlists ?? []), [watchlists]);
  const selected = selectedId === null ? null : ordered.find((watchlist) => watchlist.id === selectedId) ?? null;
  // One connection for the page; switching tabs only changes (and unsubscribes) the subscribed symbols.
  const symbols = useMemo(() => (live ? watchlistSymbols(selected) : []), [live, selected]);
  const { livePrices, connectionError } = useLivePriceSubscription(symbols, live);

  useEffect(() => {
    if (routeId === undefined && ordered.length) router.replace(`/watchlists/${ordered[0].id}`);
  }, [routeId, ordered, router]);

  const reload = useCallback(() => load(), [load]);

  return (
    <main className="min-h-screen bg-[#02182c] text-slate-100">
      <div className="mx-auto w-full max-w-[1500px] px-5 pb-16 pt-6 sm:px-8 lg:px-12">
        <AppHeader />

        {watchlists === null && isLoading && (
          <div className="grid min-h-[50vh] place-items-center" role="status">
            <div className="text-center">
              <RefreshCw className="mx-auto text-sky-300 motion-safe:animate-spin" size={26} aria-hidden="true" />
              <p className="mt-4 text-slate-400">Loading watchlists…</p>
            </div>
          </div>
        )}

        {watchlists === null && !isLoading && loadError && (
          <div role="alert" className="mx-auto mt-16 max-w-md rounded-2xl border border-rose-400/30 bg-rose-950/20 p-6 text-center">
            <p className="font-semibold text-white">Watchlists could not be loaded</p>
            <p className="mt-2 text-sm text-slate-400">{loadError}</p>
            <button type="button" onClick={() => void reload()} className={`${outlineButtonClass} mt-4`}>
              <RefreshCw size={15} aria-hidden="true" />
              Try again
            </button>
          </div>
        )}

        {watchlists !== null && ordered.length === 0 && (
          <div className="mx-auto mt-16 max-w-md rounded-2xl border border-dashed border-sky-200/15 p-8 text-center">
            <ListPlus className="mx-auto text-sky-300" size={30} aria-hidden="true" />
            <h1 className="mt-4 text-xl font-semibold text-white">No watchlists yet</h1>
            <p className="mt-2 text-sm text-slate-400">Create a watchlist to follow how securities rise and fall.</p>
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="mt-5 rounded-lg bg-sky-400/20 px-4 py-2 text-sm font-semibold text-sky-200 transition-colors hover:bg-sky-400/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              Create watchlist
            </button>
          </div>
        )}

        {ordered.length > 0 && (
          <>
            <WatchlistTabs watchlists={ordered} activeId={selected?.id ?? null} onCreate={() => setCreating(true)} />
            {selected ? (
              <WatchlistContent
                key={selected.id}
                watchlist={selected}
                watchlists={ordered}
                live={live}
                livePrices={livePrices}
                connectionError={connectionError}
                onLiveChange={setLive}
                onChanged={reload}
                onDeleted={() => {
                  const next = ordered.find((watchlist) => watchlist.id !== selected.id);
                  void reload();
                  router.replace(next ? `/watchlists/${next.id}` : "/watchlists");
                }}
              />
            ) : (
              routeId !== undefined && (
                <div role="alert" className="mx-auto mt-16 max-w-md text-center">
                  <p className="text-lg font-semibold text-white">Watchlist not found</p>
                  <p className="mt-2 text-sm text-slate-400">It may have been deleted. Pick another tab above.</p>
                  <Link href={`/watchlists/${ordered[0].id}`} className={`${outlineButtonClass} mt-4`}>
                    Open {ordered[0].name}
                  </Link>
                </div>
              )
            )}
          </>
        )}

        {creating && (
          <CreateWatchlistDialog
            hasPrimary={ordered.some((watchlist) => watchlist.isPrimary)}
            hasSecondary={ordered.some((watchlist) => watchlist.isSecondary)}
            onClose={() => setCreating(false)}
            onCreated={async (created) => {
              setCreating(false);
              await reload();
              router.push(`/watchlists/${created.id}`);
            }}
          />
        )}
      </div>
    </main>
  );
}
