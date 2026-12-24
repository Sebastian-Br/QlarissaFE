"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { NotificationOrbit } from "@/components/dataCorrection/NotificationOrbit";
import { useDataCorrectionUpdates } from "@/hooks/useDataCorrectionUpdates";
import { describeNotifications } from "@/lib/dataCorrectionList";

/**
 * Header link to the data correction requests. Glowing dots around the shield show how many of the user's own requests
 * have news and, for reviewers, how many pending requests they have not viewed yet (polled in the background).
 */
export function DataIntegrityButton() {
  const { notificationCount, updatedOwnRequestCount, unseenPendingRequestCount } = useDataCorrectionUpdates();
  const updatesText = describeNotifications(updatedOwnRequestCount, unseenPendingRequestCount);

  return (
    <span className="group relative shrink-0">
      <NotificationOrbit count={notificationCount}>
        <Link
          href="/corrections"
          aria-label={`Data corrections. ${updatesText}.`}
          className={`grid h-11 w-11 place-items-center rounded-xl border bg-slate-900/60 transition-[color,background-color,border-color,box-shadow] duration-200 hover:border-sky-300/40 hover:bg-slate-800 hover:text-sky-200 hover:shadow-[0_0_14px_rgba(56,189,248,0.35)] focus-visible:border-sky-300/50 focus-visible:text-sky-200 focus-visible:shadow-[0_0_14px_rgba(56,189,248,0.35)] active:bg-slate-800/70 ${
            notificationCount > 0 ? "border-sky-300/30 text-sky-300" : "border-sky-200/15 text-slate-300"
          }`}
        >
          <ShieldCheck size={19} aria-hidden="true" />
        </Link>
      </NotificationOrbit>
      <span
        role="tooltip"
        className="pointer-events-none absolute right-0 top-full z-30 mt-3 w-max max-w-56 rounded-lg border border-sky-200/15 bg-[#08243d] px-3 py-2 text-center !text-xs leading-relaxed text-slate-300 opacity-0 shadow-xl transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
      >
        <span className="block font-semibold text-slate-100">Data corrections</span>
        {updatesText}
      </span>
    </span>
  );
}
