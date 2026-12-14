import type { ReactNode } from "react";
import { Settings } from "lucide-react";

export type HoverBehavior = "never" | "always" | "dynamic";

export function HoverBehaviorSelector({
  behavior,
  dynamicRadius,
  onBehaviorChange,
  onDynamicRadiusChange,
}: {
  behavior: HoverBehavior;
  dynamicRadius: number;
  onBehaviorChange: (behavior: HoverBehavior) => void;
  onDynamicRadiusChange: (radius: number) => void;
}) {
  return (
    <div className="grid gap-1.5">
      <div className="text-xs font-medium text-slate-400">Hover behavior</div>
      <div className="grid overflow-hidden rounded-lg border border-sky-200/15 bg-[#061d32]">
        {(["never", "always"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={behavior === option}
            onClick={() => onBehaviorChange(option)}
            className={`h-8 text-xs font-semibold capitalize transition-all ${
              behavior === option
                ? "bg-sky-400 text-slate-950"
                : "text-slate-300 hover:bg-sky-400/10 hover:text-sky-200"
            }`}
          >
            {option}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={behavior === "dynamic"}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => onBehaviorChange("dynamic")}
          className={`relative block w-full overflow-hidden text-xs font-semibold transition-[height] duration-300 ease-out motion-reduce:transition-none active:scale-100 ${
            behavior === "dynamic"
              ? "h-14 bg-sky-400 text-slate-950"
              : "h-8 bg-[#061d32] text-slate-300 hover:bg-sky-400/10 hover:text-sky-200"
          }`}
        >
          <span className="absolute left-0 right-0 top-0 z-20 grid h-8 place-items-center text-xs font-semibold">
            Dynamic
          </span>
          {behavior === "dynamic" && (
            <div className="absolute bottom-0 left-2 right-2 top-4 grid content-center text-slate-950">
              <input
                aria-label="Dynamic circle radius"
                type="range"
                min="3"
                max="30"
                step="1"
                value={dynamicRadius}
                onChange={(event) =>
                  onDynamicRadiusChange(Number(event.target.value))
                }
                className="h-2 w-full cursor-pointer accent-[#08243d]"
              />
            </div>
          )}
        </button>
      </div>
    </div>
  );
}

export function SplitToggle({
  label,
  options,
  value,
  disabled,
  describedBy,
  onChange,
}: {
  label: string;
  options: readonly [string, string];
  value: 0 | 1;
  disabled?: boolean;
  describedBy?: string;
  onChange: (value: 0 | 1) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-describedby={describedBy}
      className="relative grid h-8 grid-cols-2 overflow-hidden rounded-lg border border-sky-200/15 bg-[#061d32]"
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-sky-400 transition-transform duration-300 ease-out motion-reduce:transition-none ${
          value === 1 ? "translate-x-full" : "translate-x-0"
        }`}
      />
      {options.map((option, index) => {
        const selected = value === index;
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(index as 0 | 1)}
            onKeyDown={(event) => {
              if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
                event.preventDefault();
                const next = (index === 0 ? 1 : 0) as 0 | 1;
                onChange(next);
                const sibling = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                  "[role=radio]",
                )[next];
                sibling?.focus();
              }
            }}
            className={`relative z-10 text-xs font-semibold transition-colors duration-300 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-200 disabled:cursor-not-allowed disabled:opacity-50 ${
              selected
                ? "text-slate-950"
                : "text-slate-300 hover:text-sky-200"
            }`}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}

export function ChartSettingsButton({
  label,
  expanded,
  onToggle,
}: {
  label: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={expanded}
      data-chart-overlay=""
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      className="pointer-events-auto absolute right-4 top-4 z-50 grid h-9 w-9 cursor-pointer place-items-center rounded-lg text-slate-400 transition-[color,filter,transform] hover:text-sky-200 hover:drop-shadow-[0_0_6px_rgba(56,189,248,0.65)] focus-visible:text-sky-200"
    >
      <Settings size={22} />
    </button>
  );
}

export interface ChartSettingsLabels {
  startDate: string;
  endDate: string;
  cardDistance: string;
  logScale: string;
}

export function ChartSettingsPanel({
  labels,
  startDate,
  endDate,
  cardDistance,
  logScale,
  liveUpdateWarning,
  fitContent,
  onStartDateChange,
  onEndDateChange,
  onCardDistanceChange,
  onLogScaleToggle,
  children,
}: {
  labels: ChartSettingsLabels;
  startDate: string;
  endDate: string;
  cardDistance: number;
  logScale: boolean;
  liveUpdateWarning?: boolean;
  fitContent?: boolean;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onCardDistanceChange: (value: number) => void;
  onLogScaleToggle: () => void;
  children?: ReactNode;
}) {
  return (
    <div
      data-chart-overlay=""
      onPointerDown={(event) => event.stopPropagation()}
      className={`absolute right-4 top-14 z-50 grid w-72 max-w-[calc(100%-2rem)] touch-pan-y gap-3 rounded-xl border border-sky-200/20 bg-[#08243d]/95 p-4 shadow-2xl ${
        fitContent
          ? ""
          : "max-h-[calc(100%-4.5rem)] overflow-y-auto"
      }`}
    >
      <label className="grid gap-1 text-xs font-medium text-slate-400">
        Start
        <input
          aria-label={labels.startDate}
          type="date"
          value={startDate}
          max={endDate || undefined}
          onChange={(event) => onStartDateChange(event.target.value)}
          className="h-9 rounded-lg border border-sky-200/15 bg-[#061d32] px-2 text-sm text-slate-100 outline-none focus:border-sky-400"
        />
      </label>
      <label className="grid gap-1 text-xs font-medium text-slate-400">
        End
        <input
          aria-label={labels.endDate}
          type="date"
          value={endDate}
          min={startDate || undefined}
          onChange={(event) => onEndDateChange(event.target.value)}
          className="h-9 rounded-lg border border-sky-200/15 bg-[#061d32] px-2 text-sm text-slate-100 outline-none focus:border-sky-400"
        />
      </label>
      {liveUpdateWarning && (
        <p className="text-xs leading-relaxed text-amber-200">
          Setting the end date can hide graph updates from live prices
        </p>
      )}
      <label className="grid gap-1 text-xs font-medium text-slate-400">
        Price card distance ({cardDistance}px)
        <input
          aria-label={labels.cardDistance}
          type="range"
          min="8"
          max="48"
          step="2"
          value={cardDistance}
          onChange={(event) => onCardDistanceChange(Number(event.target.value))}
          className="h-2 cursor-pointer accent-sky-400"
        />
      </label>
      {children}
      <div className="grid gap-1.5">
        <div className="text-xs font-medium text-slate-400">Scale</div>
        <SplitToggle
          label={labels.logScale}
          options={["Linear", "Log"]}
          value={logScale ? 1 : 0}
          onChange={(next) => {
            if ((next === 1) !== logScale) onLogScaleToggle();
          }}
        />
      </div>
    </div>
  );
}
