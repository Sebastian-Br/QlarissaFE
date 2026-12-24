import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { HeaderActions } from "@/components/HeaderActions";

/** The header of the data correction pages: brand, a link back, and the usual header actions. */
export function CorrectionsPageHeader({ backHref = "/dashboard", backLabel = "Dashboard" }: { backHref?: string; backLabel?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-sky-100/10 pb-6">
      <Link
        href="/dashboard"
        className="rounded-lg text-2xl font-bold tracking-tight text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
      >
        Qlarissa<span className="text-sky-400">.</span>
      </Link>
      <div className="flex items-center gap-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-2 rounded-xl border border-sky-200/15 px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {backLabel}
        </Link>
        <HeaderActions />
      </div>
    </header>
  );
}
