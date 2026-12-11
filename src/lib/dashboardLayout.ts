export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Rect extends Point, Size {}

export interface LayoutItem {
  id: number;
  size: Size;
}

/** A position for an element's top-left corner, and the guide line the element's edge aligns to. */
export interface SnapCandidate {
  value: number;
  line: number;
}

export interface DockingCandidates {
  x: SnapCandidate[];
  y: SnapCandidate[];
}

export interface SnapResult {
  point: Point;
  guides: { x: number | null; y: number | null };
}

export type ExpansionDirection = "right" | "left";

export const DASHBOARD_LAYOUT_VERSION = 1;
export const DASHBOARD_GAP_PX = 20;
export const DASHBOARD_SNAP_THRESHOLD_PX = 12;
const MAX_COORDINATE_PX = 100_000;

export function emptyDashboardLayout(): Map<number, Point> {
  return new Map();
}

function isCoordinate(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= MAX_COORDINATE_PX
  );
}

/** Reads a stored layout; malformed documents and entries are ignored rather than trusted. */
export function parseDashboardLayout(raw: string): Map<number, Point> {
  let document: unknown;
  try {
    document = JSON.parse(raw);
  } catch {
    return emptyDashboardLayout();
  }
  if (
    typeof document !== "object" ||
    document === null ||
    (document as { version?: unknown }).version !== DASHBOARD_LAYOUT_VERSION
  ) {
    return emptyDashboardLayout();
  }
  const watchlists = (document as { watchlists?: unknown }).watchlists;
  if (typeof watchlists !== "object" || watchlists === null || Array.isArray(watchlists))
    return emptyDashboardLayout();

  const positions = emptyDashboardLayout();
  for (const [key, value] of Object.entries(watchlists)) {
    const id = Number(key);
    if (!Number.isSafeInteger(id) || id <= 0 || String(id) !== key) continue;
    if (!Array.isArray(value) || value.length !== 2) continue;
    const [x, y] = value;
    if (isCoordinate(x) && isCoordinate(y)) positions.set(id, { x, y });
  }
  return positions;
}

export function serializeDashboardLayout(positions: ReadonlyMap<number, Point>): string {
  const watchlists: Record<string, [number, number]> = {};
  [...positions.keys()]
    .sort((left, right) => left - right)
    .forEach((id) => {
      const point = positions.get(id)!;
      watchlists[String(id)] = [
        Math.min(MAX_COORDINATE_PX, Math.max(0, Math.round(point.x))),
        Math.min(MAX_COORDINATE_PX, Math.max(0, Math.round(point.y))),
      ];
    });
  return JSON.stringify({ version: DASHBOARD_LAYOUT_VERSION, watchlists });
}

/** Keeps only the positions of the given ids. */
export function pruneDashboardLayout(
  positions: ReadonlyMap<number, Point>,
  ids: readonly number[],
): Map<number, Point> {
  const wanted = new Set(ids);
  return new Map([...positions].filter(([id]) => wanted.has(id)));
}

export function sameDashboardLayout(
  left: ReadonlyMap<number, Point>,
  right: ReadonlyMap<number, Point>,
): boolean {
  if (left.size !== right.size) return false;
  for (const [id, point] of left) {
    const other = right.get(id);
    if (!other || Math.round(other.x) !== Math.round(point.x) || Math.round(other.y) !== Math.round(point.y))
      return false;
  }
  return true;
}

export function toRect(point: Point, size: Size): Rect {
  return { x: point.x, y: point.y, width: size.width, height: size.height };
}

/** Rectangles that merely touch do not overlap. */
export function rectsOverlap(left: Rect, right: Rect): boolean {
  return (
    left.x < right.x + right.width &&
    right.x < left.x + left.width &&
    left.y < right.y + right.height &&
    right.y < left.y + left.height
  );
}

/** Enforces the left, right and top borders; the bottom is open so the canvas can grow. */
export function clampToCanvas(point: Point, size: Size, canvasWidth: number): Point {
  return {
    x: Math.min(Math.max(0, point.x), Math.max(0, canvasWidth - size.width)),
    y: Math.max(0, point.y),
  };
}

export function isFreePlacement(
  point: Point,
  size: Size,
  obstacles: readonly Rect[],
  canvasWidth: number,
): boolean {
  const clamped = clampToCanvas(point, size, canvasWidth);
  if (clamped.x !== point.x || clamped.y !== point.y) return false;
  const rect = toRect(point, size);
  return obstacles.every((obstacle) => !rectsOverlap(rect, obstacle));
}

export function layoutBottom(rects: readonly Rect[]): number {
  return rects.reduce((bottom, rect) => Math.max(bottom, rect.y + rect.height), 0);
}

/** Positions that dock an element of the given size to the canvas borders or next to/aligned with other elements. */
export function dockingCandidates(
  size: Size,
  obstacles: readonly Rect[],
  canvasWidth: number,
  gap = DASHBOARD_GAP_PX,
): DockingCandidates {
  const x: SnapCandidate[] = [
    { value: 0, line: 0 },
    { value: canvasWidth - size.width, line: canvasWidth },
  ];
  const y: SnapCandidate[] = [{ value: 0, line: 0 }];
  for (const obstacle of obstacles) {
    const right = obstacle.x + obstacle.width;
    const bottom = obstacle.y + obstacle.height;
    x.push(
      { value: obstacle.x, line: obstacle.x },
      { value: right - size.width, line: right },
      { value: right + gap, line: right + gap },
      { value: obstacle.x - gap - size.width, line: obstacle.x - gap },
    );
    y.push(
      { value: obstacle.y, line: obstacle.y },
      { value: bottom - size.height, line: bottom },
      { value: bottom + gap, line: bottom + gap },
      { value: obstacle.y - gap - size.height, line: obstacle.y - gap },
    );
  }
  const maxX = Math.max(0, canvasWidth - size.width);
  return {
    x: x.filter((candidate) => candidate.value >= 0 && candidate.value <= maxX),
    y: y.filter((candidate) => candidate.value >= 0),
  };
}

function nearestCandidate(
  value: number,
  candidates: readonly SnapCandidate[],
  threshold: number,
): SnapCandidate | null {
  let nearest: SnapCandidate | null = null;
  for (const candidate of candidates) {
    const distance = Math.abs(candidate.value - value);
    if (distance > threshold) continue;
    if (!nearest || distance < Math.abs(nearest.value - value)) nearest = candidate;
  }
  return nearest;
}

/** Magnetically snaps each axis to the closest docking candidate within the threshold. */
export function snapToCandidates(
  point: Point,
  candidates: DockingCandidates,
  threshold = DASHBOARD_SNAP_THRESHOLD_PX,
): SnapResult {
  const x = nearestCandidate(point.x, candidates.x, threshold);
  const y = nearestCandidate(point.y, candidates.y, threshold);
  return {
    point: { x: x?.value ?? point.x, y: y?.value ?? point.y },
    guides: { x: x?.line ?? null, y: y?.line ?? null },
  };
}

/** The free position closest to the requested one, preferring docking positions when the request is blocked. */
export function findNearestFreePosition(
  point: Point,
  size: Size,
  obstacles: readonly Rect[],
  canvasWidth: number,
  gap = DASHBOARD_GAP_PX,
): Point {
  const requested = clampToCanvas(point, size, canvasWidth);
  if (isFreePlacement(requested, size, obstacles, canvasWidth)) return requested;

  const candidates = dockingCandidates(size, obstacles, canvasWidth, gap);
  const xs = [...new Set([requested.x, ...candidates.x.map(({ value }) => value)])];
  const ys = [...new Set([requested.y, ...candidates.y.map(({ value }) => value)])];
  let best: Point = { x: requested.x, y: layoutBottom(obstacles) + gap };
  let bestDistance = Math.hypot(best.x - requested.x, best.y - requested.y);
  for (const y of ys) {
    for (const x of xs) {
      const distance = Math.hypot(x - requested.x, y - requested.y);
      if (distance >= bestDistance) continue;
      if (isFreePlacement({ x, y }, size, obstacles, canvasWidth)) {
        best = { x, y };
        bestDistance = distance;
      }
    }
  }
  return best;
}

/** First free position scanning top-left to right, then downward. */
export function autoPlace(
  size: Size,
  obstacles: readonly Rect[],
  canvasWidth: number,
  gap = DASHBOARD_GAP_PX,
): Point {
  const ys = [...new Set([0, ...obstacles.map((rect) => rect.y + rect.height + gap)])]
    .sort((left, right) => left - right);
  const xs = [...new Set([0, ...obstacles.map((rect) => rect.x + rect.width + gap)])]
    .filter((x) => x + size.width <= canvasWidth || x === 0)
    .sort((left, right) => left - right);
  for (const y of ys) {
    for (const x of xs) {
      if (isFreePlacement({ x, y }, size, obstacles, canvasWidth)) return { x, y };
    }
  }
  return { x: 0, y: layoutBottom(obstacles) + gap };
}

function pushDown(
  point: Point,
  size: Size,
  obstacles: readonly Rect[],
  canvasWidth: number,
  gap: number,
): Point {
  const ys = [point.y, ...obstacles.map((rect) => rect.y + rect.height + gap)]
    .filter((y) => y >= point.y)
    .sort((left, right) => left - right);
  for (const y of ys) {
    if (isFreePlacement({ x: point.x, y }, size, obstacles, canvasWidth)) return { x: point.x, y };
  }
  return { x: point.x, y: layoutBottom(obstacles) + gap };
}

/**
 * Resolves saved positions for display: positions are clamped to the borders, overlaps are pushed
 * down, and elements without a saved position are auto-placed. The saved layout itself is not changed.
 */
export function resolveDashboardLayout(
  items: readonly LayoutItem[],
  saved: ReadonlyMap<number, Point>,
  fixedObstacles: readonly Rect[],
  canvasWidth: number,
  gap = DASHBOARD_GAP_PX,
): Map<number, Point> {
  const placed: Rect[] = [...fixedObstacles];
  const resolved = new Map<number, Point>();
  const withSaved = items
    .filter((item) => saved.has(item.id))
    .sort((left, right) => {
      const a = saved.get(left.id)!;
      const b = saved.get(right.id)!;
      return a.y - b.y || a.x - b.x || left.id - right.id;
    });
  for (const item of withSaved) {
    const clamped = clampToCanvas(saved.get(item.id)!, item.size, canvasWidth);
    const point = pushDown(clamped, item.size, placed, canvasWidth, gap);
    resolved.set(item.id, point);
    placed.push(toRect(point, item.size));
  }
  for (const item of items) {
    if (resolved.has(item.id)) continue;
    const point = autoPlace(item.size, placed, canvasWidth, gap);
    resolved.set(item.id, point);
    placed.push(toRect(point, item.size));
  }
  return resolved;
}

/** Moves step by step in the given direction, skipping blocked positions, until a free position is found. */
export function nudgePosition(
  point: Point,
  delta: Point,
  size: Size,
  obstacles: readonly Rect[],
  canvasWidth: number,
  maxSteps = 500,
): Point {
  let previous = point;
  for (let step = 1; step <= maxSteps; step += 1) {
    const candidate = clampToCanvas(
      { x: point.x + delta.x * step, y: point.y + delta.y * step },
      size,
      canvasWidth,
    );
    if (candidate.x === previous.x && candidate.y === previous.y) break;
    if (isFreePlacement(candidate, size, obstacles, canvasWidth)) return candidate;
    previous = candidate;
  }
  return point;
}

/** Expands toward the right unless the expanded element would cross the right border. */
export function expansionDirection(
  point: Point,
  collapsedWidth: number,
  expandedWidth: number,
  canvasWidth: number,
): ExpansionDirection {
  if (point.x + expandedWidth <= canvasWidth) return "right";
  const roomLeft = point.x + collapsedWidth;
  const roomRight = canvasWidth - point.x;
  return roomLeft >= expandedWidth || roomLeft > roomRight ? "left" : "right";
}
