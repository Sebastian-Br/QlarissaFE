"use client";

import { useRef, type KeyboardEvent } from "react";
import {
  CORRECTION_GROUPS,
  correctionGroupLabels,
  type CorrectionGroup,
  type GroupedCorrectionRequests,
} from "@/lib/dataCorrectionList";

export const correctionTabId = (group: CorrectionGroup) => `correction-tab-${group}`;
export const correctionPanelId = (group: CorrectionGroup) => `correction-panel-${group}`;

/** Status tabs with counts; a dot marks tabs containing requests with news. Arrow keys, Home and End move between tabs. */
export function CorrectionGroupTabs({
  groups,
  selected,
  onSelect,
}: {
  groups: GroupedCorrectionRequests;
  selected: CorrectionGroup;
  onSelect: (group: CorrectionGroup) => void;
}) {
  const tabRefs = useRef<Partial<Record<CorrectionGroup, HTMLButtonElement | null>>>({});

  const selectAndFocus = (group: CorrectionGroup) => {
    onSelect(group);
    tabRefs.current[group]?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = CORRECTION_GROUPS.indexOf(selected);
    const last = CORRECTION_GROUPS.length - 1;
    const target =
      event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (target === null) return;
    event.preventDefault();
    selectAndFocus(CORRECTION_GROUPS[target]);
  };

  return (
    <div role="tablist" aria-label="Request status" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {CORRECTION_GROUPS.map((group) => {
        const isSelected = group === selected;
        const isMuted = group === "withdrawn";
        const items = groups[group];
        const hasUpdates = items.some((item) => item.hasUpdates || item.isNewForReviewer);
        return (
          <button
            key={group}
            ref={(element) => {
              tabRefs.current[group] = element;
            }}
            type="button"
            role="tab"
            id={correctionTabId(group)}
            aria-selected={isSelected}
            aria-controls={correctionPanelId(group)}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onSelect(group)}
            onKeyDown={handleKeyDown}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition-[color,background-color,border-color,box-shadow] duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 ${
              isSelected
                ? "border-sky-300/50 bg-sky-400/15 text-white shadow-[0_0_16px_-4px_rgba(56,189,248,0.5)]"
                : `border-sky-200/10 bg-slate-900/50 hover:border-sky-300/35 hover:bg-slate-800 hover:text-slate-100 hover:shadow-[0_0_14px_-4px_rgba(56,189,248,0.35)] ${isMuted ? "text-slate-500" : "text-slate-300"}`
            }`}
          >
            {correctionGroupLabels[group]}
            <span
              className={`min-w-6 rounded-full px-1.5 py-0.5 text-center !text-xs font-semibold ${
                isSelected ? "bg-sky-300/20 text-sky-100" : "bg-slate-800 text-slate-400"
              }`}
            >
              {items.length}
            </span>
            {hasUpdates && (
              <>
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sky-300 shadow-[0_0_6px_2px_rgba(56,189,248,0.7)]" />
                <span className="sr-only">(has news)</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}
