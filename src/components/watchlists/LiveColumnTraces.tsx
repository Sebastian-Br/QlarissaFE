"use client";

import { useLayoutEffect, useState, type RefObject } from "react";
import { tracePaths, type TracePoint } from "@/lib/liveTrace";

interface Geometry {
  source: TracePoint;
  columns: { target: TracePoint; left: number; width: number; top: number; height: number }[];
}

function measure(container: HTMLElement): Geometry | null {
  const source = container.querySelector("[data-live-source]");
  const table = container.querySelector("[data-live-table]");
  if (!source || !table) return null;

  const origin = container.getBoundingClientRect();
  const sourceRect = source.getBoundingClientRect();
  const tableRect = table.getBoundingClientRect();
  const elements = Array.from(container.querySelectorAll("[data-live-column]"));
  const columns = elements.map((column, index) => {
    const rect = column.getBoundingClientRect();
    const label = (column.querySelector("[data-live-label]") ?? column).getBoundingClientRect();
    // The table scrolls sideways on narrow screens, so only its visible part is wired up.
    const left = Math.min(Math.max(rect.left, tableRect.left), tableRect.right);
    const right = Math.max(Math.min(rect.right, tableRect.right), left);
    // Traces to columns scrolled out of view end side by side at the table's edge.
    const targetX = Math.min(
      Math.max(label.left + label.width / 2, tableRect.left + 8 + index * 12),
      tableRect.right - 8 - (elements.length - 1 - index) * 12,
    );
    return {
      target: { x: targetX - origin.left, y: rect.top - origin.top + 4 },
      left: left - origin.left,
      width: right - left,
      top: rect.top - origin.top,
      height: tableRect.bottom - rect.top,
    };
  });

  return {
    source: { x: sourceRect.left + sourceRect.width / 2 - origin.left, y: sourceRect.bottom - origin.top },
    columns,
  };
}

/**
 * "outline" shows the bare traces; "charge" fills them with colour from the toggle down and lights up the columns; "on"
 * shows them already filled, as the columns are in use.
 */
export type LiveTraceMode = "outline" | "charge" | "on" | null;

/**
 * Decorative overlay wiring the live-price toggle (data-live-source) to the columns it enables (data-live-column) inside
 * the positioned container.
 */
export function LiveColumnTraces({ containerRef, mode }: { containerRef: RefObject<HTMLElement | null>; mode: LiveTraceMode }) {
  const [geometry, setGeometry] = useState<Geometry | null>(null);
  const active = mode !== null;
  const colour = mode === "charge" || mode === "on" ? mode : null;
  // Each new colouring remounts the coloured layer so its animation starts over; the kind is kept while it fades out.
  const [layer, setLayer] = useState<{ shown: typeof colour; kind: typeof colour; run: number }>({ shown: null, kind: null, run: 0 });
  if (layer.shown !== colour) {
    setLayer({ shown: colour, kind: colour ?? layer.kind, run: colour ? layer.run + 1 : layer.run });
  }

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!active || !container) return;

    const update = () => setGeometry(measure(container));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(container);
    container.addEventListener("scroll", update, true);
    return () => {
      observer.disconnect();
      container.removeEventListener("scroll", update, true);
    };
  }, [active, containerRef]);

  if (!geometry) return null;

  const paths = tracePaths(geometry.source, geometry.columns.map((column) => column.target));

  return (
    <div
      aria-hidden="true"
      data-active={active}
      className="live-traces pointer-events-none absolute inset-0 z-10 opacity-0 transition-opacity duration-300 data-[active=true]:opacity-100"
    >
      <svg className="absolute inset-0 h-full w-full overflow-visible" fill="none">
        {paths.map((path, index) => {
          const { target } = geometry.columns[index];
          return (
            <g key={index}>
              <path d={path} className="stroke-slate-600/70" strokeWidth={4} strokeLinejoin="round" />
              <circle cx={target.x} cy={target.y} r={4.5} className="fill-slate-600 stroke-slate-900" strokeWidth={2} />
            </g>
          );
        })}
        <rect x={geometry.source.x - 10} y={geometry.source.y - 2} width={20} height={4} rx={1.5} className="fill-slate-600" />
      </svg>
      {layer.kind && (
        <div
          key={layer.run}
          data-charged={colour !== null}
          data-instant={layer.kind === "on"}
          className="absolute inset-0 opacity-0 transition-opacity duration-300 data-[charged=true]:opacity-100"
        >
          {layer.kind === "charge" && geometry.columns.map((column, index) => (
            <div
              key={index}
              className="live-trace-column absolute border-x border-t-2 border-x-sky-300/20 border-t-sky-300/80 bg-gradient-to-b from-sky-400/25 via-sky-400/10 to-sky-400/5"
              style={{ left: column.left, top: column.top, width: column.width, height: column.height }}
            />
          ))}
          <svg className="absolute inset-0 h-full w-full overflow-visible" fill="none">
            {paths.map((path, index) => {
              const { target } = geometry.columns[index];
              return (
                <g key={index}>
                  <path
                    d={path}
                    pathLength={1}
                    className="live-trace-fill stroke-sky-400 drop-shadow-[0_0_4px_rgba(56,189,248,0.8)]"
                    strokeWidth={2}
                    strokeLinejoin="round"
                  />
                  <path d={path} pathLength={1} className="live-trace-pulse stroke-emerald-200" strokeWidth={2} strokeLinecap="round" />
                  <circle cx={target.x} cy={target.y} r={4.5} className="live-trace-pad fill-sky-300 stroke-slate-900" strokeWidth={2} />
                </g>
              );
            })}
            <rect x={geometry.source.x - 10} y={geometry.source.y - 2} width={20} height={4} rx={1.5} className="fill-sky-300" />
          </svg>
        </div>
      )}
    </div>
  );
}
