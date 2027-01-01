export interface TracePoint {
  x: number;
  y: number;
}

const CHAMFER = 12;
const PIN_SPACING = 10;

/**
 * Circuit-board style SVG paths from a source down to each target: vertical runs joined by a horizontal lane with 45°
 * corners. Each trace leaves its own pin, and the trace reaching farther sideways turns higher up, so two traces do
 * not cross.
 */
export function tracePaths(source: TracePoint, targets: readonly TracePoint[]): string[] {
  const leftToRight = targets.map((_, index) => index).sort((a, b) => targets[a].x - targets[b].x);
  const pins: number[] = [];
  leftToRight.forEach((target, position) => {
    pins[target] = source.x + (position - (targets.length - 1) / 2) * PIN_SPACING;
  });

  const farthestFirst = targets
    .map((_, index) => index)
    .sort((a, b) => Math.abs(targets[b].x - pins[b]) - Math.abs(targets[a].x - pins[a]));

  const paths: string[] = [];
  farthestFirst.forEach((index, lane) => {
    const target = targets[index];
    const startX = pins[index];
    const drop = target.y - source.y;
    const laneY = source.y + (drop * (lane + 1)) / (targets.length + 1);
    const dx = target.x - startX;
    const corner = Math.max(0, Math.min(CHAMFER, Math.abs(dx) / 2, drop / (targets.length + 1)));
    const step = Math.sign(dx) * corner;
    paths[index] = [
      `M ${startX} ${source.y}`,
      `V ${laneY - corner}`,
      `L ${startX + step} ${laneY}`,
      `H ${target.x - step}`,
      `L ${target.x} ${laneY + corner}`,
      `V ${target.y}`,
    ].join(" ");
  });
  return paths;
}
