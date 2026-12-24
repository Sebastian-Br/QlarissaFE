import { ChevronDown } from "lucide-react";
import { DataIntegrityButton } from "@/components/dataCorrection/DataIntegrityButton";

/** Placeholder for the user settings menu (not implemented yet). */
export function UserMenuButton() {
  return (
    <button
      type="button"
      aria-label="User settings"
      className="flex items-center gap-2 rounded-xl border border-sky-200/15 bg-slate-900/60 px-3 py-2 text-sm font-medium transition-colors hover:bg-slate-800"
    >
      <span className="grid h-7 w-7 place-items-center rounded-lg bg-sky-400/15 text-xs text-sky-200">SB</span>
      <ChevronDown size={16} className="text-slate-400" />
    </button>
  );
}

/** The actions at the top right of the page header: data corrections, then the user menu. */
export function HeaderActions({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <DataIntegrityButton />
      <UserMenuButton />
    </div>
  );
}
