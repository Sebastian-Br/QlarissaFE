import { Info, RefreshCw } from "lucide-react";
import type { UpdateFeedback } from "@/api/updateFeedback";
import { formatDateTime, formatPrice } from "@/lib/formatting";
import type { Security } from "@/models/Security";

export function PriceSummary({
  security,
  livePrice,
  liveTimestamp,
  liveUpdatesUnavailable,
  isUpdating,
  updateFeedback,
  onUpdate,
}: {
  security: Security;
  livePrice: number | null;
  liveTimestamp: string | null;
  liveUpdatesUnavailable: boolean;
  isUpdating: boolean;
  updateFeedback: UpdateFeedback | null;
  onUpdate: () => void;
}) {
  return (
    <div className="lg:text-right">
      <p className="text-3xl font-semibold text-white">
        {formatPrice(livePrice ?? security.price, security)}
      </p>
      {liveUpdatesUnavailable && (
        <p className="mt-1 text-xs text-slate-500">
          Live price updates are currently unavailable.
        </p>
      )}
      <p className="mt-2 text-xs text-slate-500">
        Updated {formatDateTime(liveTimestamp ?? security.priceLastUpdatedTime)}
      </p>
      <button
        type="button"
        onClick={onUpdate}
        disabled={isUpdating}
        className="mt-5 inline-flex min-h-9 items-center gap-2 rounded-lg px-1 text-sm font-semibold text-slate-400 transition-[color,filter,transform] enabled:cursor-pointer enabled:hover:text-sky-200 enabled:hover:drop-shadow-[0_0_6px_rgba(56,189,248,0.65)] focus-visible:text-sky-200 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <RefreshCw size={22} className={isUpdating ? "motion-safe:animate-spin" : undefined} />
        {isUpdating ? "Updating..." : "Update"}
      </button>
      <span className="sr-only" role="status">{isUpdating ? "Updating security" : ""}</span>
      {updateFeedback && (
        <p
          role={updateFeedback.tone === "error" ? "alert" : "status"}
          className={`mt-3 flex items-start gap-2 text-left text-xs lg:ml-auto lg:max-w-xs ${
            updateFeedback.tone === "error" ? "text-rose-200" : "text-sky-200"
          }`}
        >
          <Info
            className={updateFeedback.tone === "error" ? "mt-0.5 shrink-0 text-rose-300" : "mt-0.5 shrink-0 text-sky-300"}
            size={14}
          />
          <span>{updateFeedback.message}</span>
        </p>
      )}
    </div>
  );
}
