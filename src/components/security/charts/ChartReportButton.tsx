"use client";

import type { PointerEvent } from "react";
import { ShieldCheck } from "lucide-react";

const stopChartPointer = (event: PointerEvent<HTMLButtonElement>) => event.stopPropagation();

/**
 * The data integrity symbol on a selected chart point; opens the report dialog. It stops pointer events so clicking it
 * neither pans the chart nor changes the selection.
 */
export function ChartReportButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      data-chart-overlay
      aria-label={label}
      title={label}
      onPointerDown={stopChartPointer}
      onPointerUp={stopChartPointer}
      onClick={onClick}
      className="pointer-events-auto -mr-1 -mt-0.5 rounded-md p-0.5 text-sky-200/80 transition-[color,background-color,box-shadow] hover:bg-sky-400/15 hover:text-sky-100 hover:shadow-[0_0_10px_rgba(56,189,248,0.45)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300"
    >
      <ShieldCheck size={14} aria-hidden="true" />
    </button>
  );
}
