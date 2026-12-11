"use client";

import { RefreshCw } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import DashboardEditToolbar from "@/components/dashboard/DashboardEditToolbar";
import DockingGuides from "@/components/dashboard/DockingGuides";
import WatchlistCard, {
  WATCHLIST_CARD_EXPANDED_SIZE,
  WATCHLIST_CARD_SIZE,
} from "@/components/dashboard/WatchlistCard";
import { useDashboardGeometry } from "@/hooks/useDashboardGeometry";
import { useDashboardLayout } from "@/hooks/useDashboardLayout";
import { useDeviceProfile } from "@/hooks/useDisplaySetting";
import { usePinnedWatchlists } from "@/hooks/usePinnedWatchlists";
import { expansionDirection, type Point } from "@/lib/dashboardLayout";

const NUDGE_STEP_PX = 8;
const NUDGE_LARGE_STEP_PX = 32;
const AUTO_SCROLL_EDGE_PX = 48;
const AUTO_SCROLL_STEP_PX = 16;

const nudgeDirections: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/**
 * The dashboard canvas: fixed elements (children, marked with the obstacle attribute) keep their grid
 * positions while pinned watchlists are freely positioned on top and can be re-docked in edit mode.
 */
export default function DashboardCanvas({ children }: { children: ReactNode }) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const instructionsId = useId();
  const profile = useDeviceProfile();
  const { watchlists, livePrices, loaded, loadError, priceConnectionError } = usePinnedWatchlists();
  const { canvasWidth, obstacles } = useDashboardGeometry(canvasRef);
  const items = useMemo(
    () => watchlists.map((watchlist) => ({ id: watchlist.id, size: WATCHLIST_CARD_SIZE })),
    [watchlists],
  );
  const layout = useDashboardLayout({ profile, items, obstacles, canvasWidth });
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [keyboardFocusedId, setKeyboardFocusedId] = useState<number | null>(null);
  const [lockedId, setLockedId] = useState<number | null>(null);
  const dragHandlersRef = useRef({ moveDrag: layout.moveDrag, endDrag: layout.endDrag });
  const dragging = layout.drag !== null;
  const expandedId = layout.editing ? null : (lockedId ?? hoveredId ?? keyboardFocusedId);

  useEffect(() => {
    dragHandlersRef.current = { moveDrag: layout.moveDrag, endDrag: layout.endDrag };
  });

  const toCanvasPoint = useCallback((clientX: number, clientY: number): Point => {
    const rect = canvasRef.current?.getBoundingClientRect();
    return { x: clientX - (rect?.left ?? 0), y: clientY - (rect?.top ?? 0) };
  }, []);

  useEffect(() => {
    if (!dragging) return;
    const move = (event: PointerEvent) => {
      if (event.clientY > window.innerHeight - AUTO_SCROLL_EDGE_PX) window.scrollBy(0, AUTO_SCROLL_STEP_PX);
      else if (event.clientY < AUTO_SCROLL_EDGE_PX) window.scrollBy(0, -AUTO_SCROLL_STEP_PX);
      dragHandlersRef.current.moveDrag(toCanvasPoint(event.clientX, event.clientY));
    };
    const drop = () => dragHandlersRef.current.endDrag(true);
    const cancel = () => dragHandlersRef.current.endDrag(false);
    const keyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      cancel();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", keyDown);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", keyDown);
    };
  }, [dragging, toCanvasPoint]);

  const startEditing = () => {
    setLockedId(null);
    setHoveredId(null);
    setKeyboardFocusedId(null);
    layout.startEditing();
  };

  const beginDrag = (id: number, event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    layout.beginDrag(id, toCanvasPoint(event.clientX, event.clientY));
  };

  const nudge = (id: number, event: KeyboardEvent<HTMLElement>) => {
    const direction = nudgeDirections[event.key];
    if (!direction || event.target !== event.currentTarget || dragging) return;
    event.preventDefault();
    const step = event.shiftKey ? NUDGE_LARGE_STEP_PX : NUDGE_STEP_PX;
    layout.nudge(id, { x: direction.x * step, y: direction.y * step });
  };

  const status = loadError && watchlists.length === 0 ? (
    <p className="rounded-xl border border-rose-300/20 bg-rose-400/10 p-4 text-sm text-rose-200" role="alert">
      Pinned watchlists are unavailable. Try again shortly.
    </p>
  ) : loaded && watchlists.length === 0 ? (
    <div className="grid min-h-28 place-items-center rounded-2xl border border-dashed border-sky-200/15 bg-slate-900/30 px-5 text-center">
      <div>
        <RefreshCw size={18} className="mx-auto mb-2 text-sky-300/70" />
        <p className="text-sm text-slate-400">Pin a watchlist to see its movers here.</p>
      </div>
    </div>
  ) : null;

  return (
    <div className="pb-8 pt-4">
      <DashboardEditToolbar
        editing={layout.editing}
        dirty={layout.dirty}
        saveError={layout.saveError}
        canEdit={watchlists.length > 0 && canvasWidth > 0}
        instructionsId={instructionsId}
        onEdit={startEditing}
        onCancel={layout.cancelEditing}
        onSave={layout.saveLayout}
        onAutoArrange={layout.autoArrange}
      />
      {loadError && watchlists.length > 0 && (
        <p className="sr-only" role="status">Pinned watchlist refresh failed; showing the last loaded data.</p>
      )}
      {priceConnectionError && (
        <p className="sr-only" role="status">Live watchlist prices are reconnecting.</p>
      )}
      <div
        ref={canvasRef}
        aria-label="Dashboard"
        className="relative transition-[min-height] duration-300"
        style={{ minHeight: layout.canvasHeight || undefined }}
      >
        <section className="grid gap-5 xl:grid-cols-[1fr_1.45fr_1fr]">
          <div className={status ? "" : "hidden xl:block"}>{status}</div>
          {children}
        </section>
        {layout.editing && (
          <DockingGuides obstacles={obstacles} drag={layout.drag} dragSize={WATCHLIST_CARD_SIZE} />
        )}
        <section aria-label="Pinned watchlists">
          {watchlists.map((watchlist) => {
            const resolved = layout.positions.get(watchlist.id);
            if (!resolved) return null;
            const isDragged = layout.drag?.id === watchlist.id;
            const position = isDragged && layout.drag ? layout.drag.current : resolved;
            return (
              <WatchlistCard
                key={watchlist.id}
                watchlist={watchlist}
                livePrices={livePrices}
                position={position}
                expanded={expandedId === watchlist.id}
                locked={lockedId === watchlist.id}
                direction={expansionDirection(
                  resolved,
                  WATCHLIST_CARD_SIZE.width,
                  WATCHLIST_CARD_EXPANDED_SIZE.width,
                  canvasWidth,
                )}
                editing={layout.editing}
                dragging={isDragged}
                editInstructionsId={instructionsId}
                onHoverChange={(hovered) =>
                  setHoveredId((current) => (hovered ? watchlist.id : current === watchlist.id ? null : current))
                }
                onKeyboardFocusChange={(focused) =>
                  setKeyboardFocusedId((current) =>
                    focused ? watchlist.id : current === watchlist.id ? null : current,
                  )
                }
                onToggleLock={() => setLockedId((current) => (current === watchlist.id ? null : watchlist.id))}
                onEditPointerDown={(event) => beginDrag(watchlist.id, event)}
                onEditKeyDown={(event) => nudge(watchlist.id, event)}
              />
            );
          })}
        </section>
      </div>
    </div>
  );
}
