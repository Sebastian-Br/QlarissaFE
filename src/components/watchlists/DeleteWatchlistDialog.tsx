import { useEffect, useRef, useState } from "react";
import { removeWatchlist } from "@/api/watchlistApi";
import type { WatchlistMinimal } from "@/models/WatchlistMinimal";

/** Confirms deleting a watchlist (its watched securities are not affected). */
export function DeleteWatchlistDialog({
  watchlist,
  onClose,
  onDeleted,
}: {
  watchlist: WatchlistMinimal;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !deleting) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, deleting]);

  const confirm = async () => {
    setDeleting(true);
    setError(null);
    try {
      await removeWatchlist(watchlist.id);
      onDeleted();
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : "Unable to delete watchlist.");
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !deleting) onClose();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-watchlist-title"
        aria-describedby="delete-watchlist-description"
        className="w-full max-w-md rounded-2xl border border-rose-300/20 bg-slate-900 p-6 shadow-2xl shadow-slate-950/60"
      >
        <h2 id="delete-watchlist-title" className="text-lg font-semibold text-white">
          Delete &ldquo;{watchlist.name}&rdquo;?
        </h2>
        <p id="delete-watchlist-description" className="mt-3 text-sm text-slate-400">
          The watchlist is removed for good. The securities themselves stay available.
        </p>
        {error && (
          <p role="alert" className="mt-4 text-sm text-rose-300">
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button
            ref={cancelRef}
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="rounded-lg border border-sky-200/15 px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:border-sky-300/40 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={deleting}
            className="rounded-lg bg-rose-500/80 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {deleting ? "Deleting…" : "Delete watchlist"}
          </button>
        </div>
      </div>
    </div>
  );
}
