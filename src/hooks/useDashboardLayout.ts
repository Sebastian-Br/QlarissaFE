import { useCallback, useMemo, useState } from "react";
import {
  clampToCanvas,
  DASHBOARD_GAP_PX,
  dockingCandidates,
  findNearestFreePosition,
  layoutBottom,
  nudgePosition,
  parseDashboardLayout,
  pruneDashboardLayout,
  resolveDashboardLayout,
  sameDashboardLayout,
  serializeDashboardLayout,
  snapToCandidates,
  toRect,
  type DockingCandidates,
  type LayoutItem,
  type Point,
  type Rect,
} from "@/lib/dashboardLayout";
import { useDisplaySetting } from "@/hooks/useDisplaySetting";
import type { DeviceProfile } from "@/models/DisplaySettings";

const EMPTY_POSITIONS: ReadonlyMap<number, Point> = new Map();

interface Draft {
  profile: DeviceProfile;
  initial: ReadonlyMap<number, Point>;
  positions: ReadonlyMap<number, Point>;
}

export interface DashboardDrag {
  id: number;
  /** Where the element follows the pointer (borders enforced). */
  current: Point;
  /** Where the element docks when dropped. */
  target: Point;
  guides: { x: number | null; y: number | null };
  candidates: DockingCandidates;
}

interface DragSession {
  id: number;
  offset: Point;
  origin: Point;
}

export interface DashboardLayoutState {
  positions: ReadonlyMap<number, Point>;
  canvasHeight: number;
  editing: boolean;
  dirty: boolean;
  saveError: boolean;
  drag: DashboardDrag | null;
  startEditing: () => void;
  cancelEditing: () => void;
  saveLayout: () => void;
  autoArrange: () => void;
  beginDrag: (id: number, pointer: Point) => void;
  moveDrag: (pointer: Point) => void;
  endDrag: (commit: boolean) => void;
  nudge: (id: number, delta: Point) => void;
}

/**
 * Owns the persisted dashboard layout of one device profile and the edit-mode draft. Layout changes
 * are only possible while editing; Save persists the draft, Cancel discards it.
 */
export function useDashboardLayout({
  profile,
  items,
  obstacles,
  canvasWidth,
}: {
  profile: DeviceProfile;
  items: readonly LayoutItem[];
  obstacles: readonly Rect[];
  canvasWidth: number;
}): DashboardLayoutState {
  const [raw, setRaw] = useDisplaySetting(profile, "dashboard.layout");
  const saved = useMemo(() => parseDashboardLayout(raw), [raw]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [session, setSession] = useState<DragSession | null>(null);
  const [drag, setDrag] = useState<DashboardDrag | null>(null);
  const [saveError, setSaveError] = useState(false);
  // A draft belongs to the profile it was started in; switching profiles leaves edit mode.
  const activeDraft = draft !== null && draft.profile === profile ? draft : null;
  const editing = activeDraft !== null;
  const ids = useMemo(() => items.map(({ id }) => id), [items]);
  const sizes = useMemo(() => new Map(items.map((item) => [item.id, item.size])), [items]);

  const positions = useMemo(
    () =>
      canvasWidth > 0
        ?         resolveDashboardLayout(items, activeDraft?.positions ?? saved, obstacles, canvasWidth)
        : EMPTY_POSITIONS,
            [activeDraft, canvasWidth, items, obstacles, saved],
  );

  const othersFor = useCallback(
    (id: number): Rect[] => [
      ...obstacles,
      ...items
        .filter((item) => item.id !== id && positions.has(item.id))
        .map((item) => toRect(positions.get(item.id)!, item.size)),
    ],
    [items, obstacles, positions],
  );

  const updateDraft = useCallback((id: number, point: Point) => {
    setDraft((current) => {
      if (!current) return current;
      const next = new Map(current.positions);
      next.set(id, point);
      return { ...current, positions: next };
    });
  }, []);

  const startEditing = useCallback(() => {
    if (canvasWidth <= 0) return;
    const initial = new Map(positions);
    setSaveError(false);
    setDraft({ profile, initial, positions: initial });
  }, [canvasWidth, positions, profile]);

  const cancelEditing = useCallback(() => {
    setSession(null);
    setDrag(null);
    setDraft(null);
  }, []);

  const saveLayout = useCallback(() => {
    if (!editing) return;
    try {
      setRaw(serializeDashboardLayout(pruneDashboardLayout(positions, ids)));
      setSaveError(false);
      cancelEditing();
    } catch (error) {
      console.warn("Unable to save the dashboard layout.", error);
      setSaveError(true);
    }
  }, [cancelEditing, editing, ids, positions, setRaw]);

  const autoArrange = useCallback(() => {
    if (!editing) return;
    setDraft((current) =>
      current && {
        ...current,
        positions: resolveDashboardLayout(items, EMPTY_POSITIONS, obstacles, canvasWidth),
      },
    );
  }, [canvasWidth, editing, items, obstacles]);

  const computeDrag = useCallback(
    (id: number, proposed: Point): DashboardDrag | null => {
      const size = sizes.get(id);
      if (!size) return null;
      const others = othersFor(id);
      const candidates = dockingCandidates(size, others, canvasWidth);
      const current = clampToCanvas(proposed, size, canvasWidth);
      const snapped = snapToCandidates(current, candidates);
      const target = findNearestFreePosition(snapped.point, size, others, canvasWidth);
      return {
        id,
        current,
        target,
        guides: snapToCandidates(target, candidates, 0.5).guides,
        candidates,
      };
    },
    [canvasWidth, othersFor, sizes],
  );

  const beginDrag = useCallback(
    (id: number, pointer: Point) => {
      const origin = positions.get(id);
      if (!editing || !origin) return;
      setSession({ id, origin, offset: { x: pointer.x - origin.x, y: pointer.y - origin.y } });
      setDrag(computeDrag(id, origin));
    },
    [computeDrag, editing, positions],
  );

  const moveDrag = useCallback(
    (pointer: Point) => {
      if (!session) return;
      setDrag(computeDrag(session.id, {
        x: pointer.x - session.offset.x,
        y: pointer.y - session.offset.y,
      }));
    },
    [computeDrag, session],
  );

  const endDrag = useCallback(
    (commit: boolean) => {
      if (commit && drag) updateDraft(drag.id, drag.target);
      setSession(null);
      setDrag(null);
    },
    [drag, updateDraft],
  );

  const nudge = useCallback(
    (id: number, delta: Point) => {
      const origin = positions.get(id);
      const size = sizes.get(id);
      if (!editing || !origin || !size) return;
      const next = nudgePosition(origin, delta, size, othersFor(id), canvasWidth);
      if (next.x !== origin.x || next.y !== origin.y) updateDraft(id, next);
    },
    [canvasWidth, editing, othersFor, positions, sizes, updateDraft],
  );

  const canvasHeight = useMemo(() => {
    const rects = items
      .filter((item) => positions.has(item.id))
      .map((item) => toRect(positions.get(item.id)!, item.size));
    let bottom = layoutBottom([...obstacles, ...rects]);
    if (editing) {
      const tallest = items.reduce((height, item) => Math.max(height, item.size.height), 0);
      const dragBottom = drag ? drag.current.y + (sizes.get(drag.id)?.height ?? 0) : 0;
      // Free room below the content lets elements be docked further down, growing the page.
      bottom = Math.max(bottom, dragBottom) + tallest + DASHBOARD_GAP_PX * 2;
    }
    return bottom;
  }, [drag, editing, items, obstacles, positions, sizes]);

  const dirty = activeDraft !== null && !sameDashboardLayout(activeDraft.initial, activeDraft.positions);

  return {
    positions,
    canvasHeight,
    editing,
    dirty,
    saveError,
    drag: editing ? drag : null,
    startEditing,
    cancelEditing,
    saveLayout,
    autoArrange,
    beginDrag,
    moveDrag,
    endDrag,
    nudge,
  };
}
