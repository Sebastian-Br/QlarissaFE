import { useEffect, useRef, useState } from "react";
import { Plus, Search } from "lucide-react";
import { searchSecuritiesInternally, type SearchResult } from "@/api/dashboardApi";
import { watchSecurity } from "@/api/watchlistApi";
import { securityTypeLabel, uniqueBySymbol } from "@/components/search/SecuritySearch";

/** Searches Qlarissa's securities and adds a chosen one to the watchlist. */
export function AddSecurityPicker({
  watchlistId,
  watchedSecurityIds,
  onAdded,
}: {
  watchlistId: number;
  watchedSecurityIds: ReadonlySet<number>;
  onAdded: () => Promise<void> | void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [addingId, setAddingId] = useState<number | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setIsSearching(false);
      setSearchError(false);
      return;
    }
    const controller = new AbortController();
    const requestId = ++requestRef.current;
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      setSearchError(false);
      try {
        const found = await searchSecuritiesInternally(trimmed, controller.signal);
        if (requestId === requestRef.current) setResults(uniqueBySymbol(found).filter((result) => typeof result.id === "number"));
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        if (requestId === requestRef.current) {
          setResults([]);
          setSearchError(true);
        }
      } finally {
        if (requestId === requestRef.current) setIsSearching(false);
      }
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const add = async (securityId: number) => {
    setAddingId(securityId);
    setAddError(null);
    try {
      await watchSecurity(watchlistId, securityId);
      await onAdded();
      setQuery("");
    } catch (cause) {
      setAddError(cause instanceof Error && cause.message ? cause.message : "Unable to add security to watchlist.");
    } finally {
      setAddingId(null);
    }
  };

  const showResults = query.trim().length > 0;

  return (
    <div className="relative w-full sm:max-w-md">
      <div className="flex items-center gap-2 rounded-xl border border-sky-200/15 bg-slate-950/60 px-3 focus-within:border-sky-400/60">
        <Search size={16} className="shrink-0 text-sky-300" aria-hidden="true" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Add a security to this watchlist"
          aria-label="Search securities to add to this watchlist"
          className="h-10 w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
        />
        {isSearching && <span className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-sky-300 border-t-transparent" />}
      </div>
      {addError && <p role="alert" className="mt-2 text-sm text-rose-300">{addError}</p>}
      {showResults && (
        <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-30 max-h-80 overflow-y-auto rounded-xl border border-sky-200/15 bg-[#08243d] p-2 shadow-2xl shadow-slate-950/50">
          {searchError ? (
            <p className="p-3 text-center text-sm text-slate-400">Search is temporarily unavailable. Please try again.</p>
          ) : results.length ? (
            <ul>
              {results.map((result) => {
                const id = result.id as number;
                const watched = watchedSecurityIds.has(id);
                return (
                  <li key={id}>
                    <button
                      type="button"
                      disabled={watched || addingId !== null}
                      onClick={() => add(id)}
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors enabled:hover:bg-slate-800/80 focus-visible:bg-slate-800/80 focus-visible:outline-none disabled:cursor-not-allowed"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-100">{result.name}</span>
                        <span className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                          {result.symbol}
                          <span className="rounded bg-slate-700/70 px-1 py-px text-[9px] font-medium uppercase tracking-wide text-slate-300">
                            {securityTypeLabel(result.securityType)}
                          </span>
                        </span>
                      </span>
                      {watched ? (
                        <span className="text-xs text-slate-500">Already watched</span>
                      ) : addingId === id ? (
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-sky-300 border-t-transparent" />
                      ) : (
                        <Plus size={16} className="text-sky-300" aria-label="Add" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            !isSearching && <p className="p-3 text-center text-sm text-slate-500">No securities found. Use the search at the top to add unknown ones to Qlarissa first.</p>
          )}
        </div>
      )}
    </div>
  );
}
