"use client";

import { Lock } from "lucide-react";
import type { DashboardDrag } from "@/hooks/useDashboardLayout";
import type { Rect, Size } from "@/lib/dashboardLayout";

function uniqueLines(values: number[]): number[] {
  return [...new Set(values.map((value) => Math.round(value)))];
}

/** Edit-mode visual guide: enforced borders, fixed elements, docking lines and the drop target. */
export default function DockingGuides({
  obstacles,
  drag,
  dragSize,
}: {
  obstacles: readonly Rect[];
  drag: DashboardDrag | null;
  dragSize: Size;
}) {
  const verticalLines = drag ? uniqueLines(drag.candidates.x.map(({ line }) => line)) : [];
  const horizontalLines = drag ? uniqueLines(drag.candidates.y.map(({ line }) => line)) : [];
  const activeX = drag?.guides.x != null ? Math.round(drag.guides.x) : null;
  const activeY = drag?.guides.y != null ? Math.round(drag.guides.y) : null;
  const lineTone = (active: boolean) =>
    active ? "bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.8)]" : "bg-sky-300/15";

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20">
      <div className="absolute inset-0 rounded-t-2xl border-x-2 border-t-2 border-dashed border-sky-300/35 bg-[linear-gradient(to_bottom,rgba(56,189,248,0.04),transparent)]" />
      <div className="absolute inset-x-0 bottom-0 flex h-16 items-end justify-center bg-gradient-to-b from-transparent to-sky-400/5 pb-2">
        <span className="rounded-full border border-sky-300/20 bg-slate-900/80 px-3 py-1 !text-xs text-sky-200/80">
          Dock below to extend the page
        </span>
      </div>
      {obstacles.map((rect, index) => (
        <div
          key={index}
          style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
          className="pointer-events-auto absolute flex items-start justify-end rounded-2xl border-2 border-dashed border-slate-400/30 bg-slate-950/40 p-2 backdrop-grayscale"
        >
          <span className="flex items-center gap-1 rounded-md bg-slate-800/90 px-1.5 py-0.5 !text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <Lock size={10} /> Fixed
          </span>
        </div>
      ))}
      {verticalLines.map((line) => (
        <div
          key={`v${line}`}
          style={{ left: line }}
          className={`absolute inset-y-0 w-px -translate-x-1/2 transition-colors duration-150 ${lineTone(activeX === line)}`}
        />
      ))}
      {horizontalLines.map((line) => (
        <div
          key={`h${line}`}
          style={{ top: line }}
          className={`absolute inset-x-0 h-px -translate-y-1/2 transition-colors duration-150 ${lineTone(activeY === line)}`}
        />
      ))}
      {drag && (
        <div
          style={{
            transform: `translate(${drag.target.x}px, ${drag.target.y}px)`,
            width: dragSize.width,
            height: dragSize.height,
          }}
          className="absolute left-0 top-0 rounded-2xl border-2 border-dashed border-emerald-300/80 bg-emerald-300/10 transition-transform duration-150 ease-out"
        />
      )}
    </div>
  );
}
