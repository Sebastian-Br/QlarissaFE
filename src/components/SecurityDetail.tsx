"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Info, RefreshCw } from "lucide-react";

import Link from "next/link";
import { useParams } from "next/navigation";
import { getSecurity, updateSecurity } from "@/api/securityApi";
import { UPDATE_FEEDBACK_DURATION_MS, toUpdateFeedback, type UpdateFeedback } from "@/api/updateFeedback";
import { DataIntegrityButton } from "@/components/dataCorrection/DataIntegrityButton";
import { ReportDataDialog } from "@/components/dataCorrection/ReportDataDialog";
import { DividendPayoutChart } from "@/components/security/charts/DividendPayoutChart";
import { PriceHistoryChart } from "@/components/security/charts/PriceHistoryChart";
import { TypeSpecificDetails } from "@/components/security/details/TypeSpecificDetails";
import { PriceSummary } from "@/components/security/PriceSummary";
import { SecurityHeader } from "@/components/security/SecurityHeader";
import { GraphSettingsProvider } from "@/hooks/GraphSettingsProvider";
import { useLivePrices } from "@/hooks/useLivePrices";
import { useGraphSettings } from "@/hooks/useGraphSettings";
import { useSecurityWatchlists } from "@/hooks/useSecurityWatchlists";
import { dateOnlyFromTimestamp } from "@/lib/livePrices";
import {
  isReportablePriceDate,
  lastStoredPriceDate,
  payoutSelectionReportTargets,
  priceSelectionReportTargets,
  type CorrectionReportTarget,
} from "@/lib/dataCorrectionReport";
import { mergeLiveUpdate } from "@/lib/liveSeries";
import {
  DEFAULT_TOTAL_RETURN_BASE_VALUE,
  latestTotalReturnPoint,
  totalReturnsToChartHistory,
  type ChartPricePoint,
  type SeriesMode,
} from "@/lib/totalReturn";
import { GraphDataSource } from "@/models/GraphSettings";
import {
  SecurityType,
  type Security,
} from "@/models/Security";

function SecurityDetailContent() {
  const { id } = useParams<{ id: string }>();
  const securityId = Number(id);
  const [security, setSecurity] = useState<Security | null>(null);
  const [graphHistory, setGraphHistory] = useState<ChartPricePoint[]>([]);
  const [seriesMode, setSeriesMode] = useState<SeriesMode>({ kind: "price" });
  const [error, setError] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [updateFeedback, setUpdateFeedback] = useState<UpdateFeedback | null>(null);
  const [reportTargets, setReportTargets] = useState<CorrectionReportTarget[] | null>(null);
  const updateRequest = useRef(0);
  const lastLoadedRefreshVersion = useRef(0);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearFeedbackTimer = useCallback(() => {
    if (feedbackTimer.current !== null) clearTimeout(feedbackTimer.current);
    feedbackTimer.current = null;
  }, []);
  useEffect(() => clearFeedbackTimer, [clearFeedbackTimer]);
  const graphSettings = useGraphSettings(GraphDataSource.Security);
  const securitySettings = graphSettings.settings.dataSource === GraphDataSource.Security
    ? graphSettings.settings
    : null;
  const watchlists = useSecurityWatchlists(securityId);
  const { livePrice, liveTimestamp, liveUpdatesUnavailable, latestLiveUpdateRef } = useLivePrices({
    security,
    securityId,
    setGraphHistory,
    seriesMode,
  });

  useEffect(() => {
    setSecurity(null);
    setGraphHistory([]);
    setSeriesMode({ kind: "price" });
    setIsUpdating(false);
    setUpdateFeedback(null);
    setReportTargets(null);
    clearFeedbackTimer();
    if (!Number.isInteger(securityId) || securityId < 1) {
      setError(true);
      return;
    }
    setError(false);
  }, [securityId, clearFeedbackTimer]);

  useEffect(() => () => {
    updateRequest.current += 1;
  }, [securityId]);

  useEffect(() => {
    if (!Number.isInteger(securityId) || securityId < 1 || !graphSettings.ready || !securitySettings || graphSettings.invalidTotalReturnBase)
      return;
    const controller = new AbortController();
    getSecurity(securityId, securitySettings, controller.signal, refreshVersion > lastLoadedRefreshVersion.current)
      .then((loadedSecurity) => {
        if (controller.signal.aborted) return;
        lastLoadedRefreshVersion.current = refreshVersion;
        // Series, mode and anchor are derived from the same response so live updates never mix series.
        const mode: SeriesMode = securitySettings.asTotalReturn
          ? {
              kind: "totalReturn",
              anchor: latestTotalReturnPoint(loadedSecurity.priceHistoryAsTotalReturns),
            }
          : { kind: "price" };
        const history = mode.kind === "totalReturn"
          ? totalReturnsToChartHistory(loadedSecurity.priceHistoryAsTotalReturns)
          : loadedSecurity.priceHistory ?? [];
        setSecurity(loadedSecurity);
        setSeriesMode(mode);
        setError(false);
        const latest = latestLiveUpdateRef.current;
        const date = latest ? dateOnlyFromTimestamp(latest.timestamp) : null;
        setGraphHistory(latest && date && latest.symbol.toUpperCase() === loadedSecurity.symbol.toUpperCase()
          ? mergeLiveUpdate(history, mode, latest, date)
          : history);
      })
      .catch((cause) => {
        if (!controller.signal.aborted && !(cause instanceof DOMException && cause.name === "AbortError"))
          setError(true);
      });
    return () => controller.abort();
  }, [securityId, graphSettings.ready, graphSettings.invalidTotalReturnBase, securitySettings, latestLiveUpdateRef, refreshVersion]);

  const handleUpdate = async () => {
    if (isUpdating) return;

    const request = ++updateRequest.current;
    setIsUpdating(true);
    clearFeedbackTimer();
    setUpdateFeedback(null);
    try {
      await updateSecurity(securityId);
      if (request !== updateRequest.current) return;
      setRefreshVersion((version) => version + 1);
    } catch (cause) {
      if (request !== updateRequest.current) return;
      setUpdateFeedback(toUpdateFeedback(cause));
      feedbackTimer.current = setTimeout(() => {
        feedbackTimer.current = null;
        setUpdateFeedback(null);
      }, UPDATE_FEEDBACK_DURATION_MS);
    } finally {
      if (request === updateRequest.current) setIsUpdating(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#02182c] text-slate-100">
      <div className="mx-auto w-full max-w-[1500px] px-5 py-6 sm:px-8 lg:px-12">
        <header className="flex items-center justify-between border-b border-sky-100/10 pb-6">
          <Link
            href="/dashboard"
            className="text-2xl font-bold tracking-tight text-white"
          >
            Qlarissa<span className="text-sky-400">.</span>
          </Link>
          <div className="flex items-center gap-3">
            <DataIntegrityButton />
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl border border-sky-200/15 px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <ArrowLeft size={16} />
              Dashboard
            </Link>
          </div>
        </header>
        {graphSettings.invalidTotalReturnBase && (
          <div role="alert" className="mx-auto mt-10 max-w-xl rounded-xl border border-rose-400/40 bg-rose-950/30 p-5 text-center">
            <Info className="mx-auto text-rose-300" size={24} />
            <h1 className="mt-3 text-lg font-semibold text-white">Invalid total return base value</h1>
            <p className="mt-2 text-sm text-slate-300">
              The saved base value ({String(securitySettings?.totalReturnBaseValue)}) must be a number greater than 0.
            </p>
            <button
              type="button"
              onClick={() => graphSettings.updateTotalReturn({ totalReturnBaseValue: DEFAULT_TOTAL_RETURN_BASE_VALUE })}
              className="mt-4 rounded-lg border border-sky-400 px-4 py-2 text-sm font-semibold text-sky-200 transition-colors hover:bg-sky-400/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              Reset base value to 100
            </button>
          </div>
        )}
        {!security && !error && !graphSettings.error && !graphSettings.invalidTotalReturnBase && (
          <div className="grid min-h-[65vh] place-items-center">
            <div className="text-center">
              <RefreshCw
                className="mx-auto animate-spin text-sky-300"
                size={26}
              />
              <p className="mt-4 text-slate-400">Loading security…</p>
            </div>
          </div>
        )}
        {(error || graphSettings.error) && (
          <div className="grid min-h-[65vh] place-items-center text-center">
            <div>
              <Info className="mx-auto text-rose-300" size={28} />
              <h1 className="mt-4 text-xl font-semibold text-white">
                Security unavailable
              </h1>
              <p className="mt-2 text-slate-400">
                This security could not be loaded. Please return to the
                dashboard and try again.
              </p>
            </div>
          </div>
        )}
        {security && (
          <div className="py-8">
            <section className="flex flex-col justify-between gap-6 rounded-t-2xl rounded-b-none border border-b-0 border-sky-200/15 bg-gradient-to-br from-slate-900/80 to-[#08243d] p-6 shadow-xl shadow-slate-950/20 sm:p-8 lg:flex-row lg:items-start">
              <div className="min-w-0 flex-1">
                <SecurityHeader security={security} watchlists={watchlists} />
              </div>
              <PriceSummary
                security={security}
                livePrice={livePrice}
                liveTimestamp={liveTimestamp}
                liveUpdatesUnavailable={liveUpdatesUnavailable}
                isUpdating={isUpdating}
                updateFeedback={updateFeedback}
                onUpdate={handleUpdate}
              />
            </section>
            <PriceHistoryChart
              security={security}
              priceHistory={graphHistory}
              graphSettings={graphSettings}
              asTotalReturn={seriesMode.kind === "totalReturn"}
              livePriceDate={
                liveTimestamp ? dateOnlyFromTimestamp(liveTimestamp) : null
              }
              onReportDataPoint={(date) => {
                const targets = priceSelectionReportTargets(
                  date,
                  security.priceHistory ?? [],
                  security.securityType === SecurityType.Stock || security.securityType === SecurityType.ETF
                    ? security.splits ?? []
                    : null,
                );
                if (targets.length > 0) setReportTargets(targets);
              }}
              canReportDate={(date) => isReportablePriceDate(date, security.priceHistory ?? [])}
            />
            {security.securityType === SecurityType.Stock &&
              security.dividendPayouts?.length > 0 && (
                <DividendPayoutChart
                  payouts={security.dividendPayouts}
                  security={security}
                  onReportPayout={(payout) => setReportTargets(payoutSelectionReportTargets(payout, security.dividendPayouts, lastStoredPriceDate(security.priceHistory ?? [])))}
                />
              )}
            {security.securityType === SecurityType.ETF &&
              security.distributionEvents?.length > 0 && (
                <DividendPayoutChart
                  payouts={security.distributionEvents}
                  security={security}
                  title="Distributions"
                  onReportPayout={(payout) => setReportTargets(payoutSelectionReportTargets(payout, security.distributionEvents, lastStoredPriceDate(security.priceHistory ?? [])))}
                />
              )}
            {reportTargets && (
              <ReportDataDialog
                securityId={security.id}
                securityName={security.name}
                targets={reportTargets}
                onClose={() => setReportTargets(null)}
              />
            )}
            <div className="mt-6">
              <div className="grid content-start gap-6">
                <TypeSpecificDetails security={security} />
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

const SECURITY_DETAIL_GRAPH_SOURCES = [GraphDataSource.Security, GraphDataSource.DividendPayouts];

export default function SecurityDetail() {
  return (
    <GraphSettingsProvider dataSources={SECURITY_DETAIL_GRAPH_SOURCES}>
      <SecurityDetailContent />
    </GraphSettingsProvider>
  );
}
