import { CandlestickChart, Coins, Split, type LucideIcon } from "lucide-react";
import { correctionKindLabels, correctionStatusLabels } from "@/lib/dataCorrectionList";
import type { CorrectionKind, CorrectionStatus } from "@/models/DataCorrection";

const badgeBase = "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 !text-xs font-medium whitespace-nowrap";

const kindIcons: Record<CorrectionKind, LucideIcon> = {
  dailyPrice: CandlestickChart,
  dividendPayout: Coins,
  split: Split,
};

export function CorrectionKindBadge({ kind }: { kind: CorrectionKind }) {
  const Icon = kindIcons[kind];
  return (
    <span className={`${badgeBase} border-sky-300/25 bg-sky-400/10 text-sky-200`}>
      <Icon size={13} aria-hidden="true" />
      {correctionKindLabels[kind]}
    </span>
  );
}

const statusStyles: Record<CorrectionStatus, string> = {
  pending: "border-sky-300/25 bg-sky-400/10 text-sky-200",
  approved: "border-emerald-300/30 bg-emerald-400/10 text-emerald-200",
  approvedWithChanges: "border-teal-300/30 bg-teal-400/10 text-teal-100 border-dashed",
  rejected: "border-rose-300/30 bg-rose-400/10 text-rose-200",
  withdrawn: "border-slate-500/30 bg-slate-700/30 text-slate-400",
};

export function CorrectionStatusBadge({ status }: { status: CorrectionStatus }) {
  return <span className={`${badgeBase} ${statusStyles[status]}`}>{correctionStatusLabels[status]}</span>;
}
