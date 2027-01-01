import { memo, useMemo } from "react";
import { useDistributionSettings } from "@/hooks/useDistributionSettings";
import { calculateVisibleCagr } from "@/lib/chart/cagr";
import { calculateSlidingGrowth } from "@/lib/chart/distribution";
import type { ChartPricePoint } from "@/lib/totalReturn";
import { DistributionChart } from "./DistributionChart";

export const GrowthDistributionChart = memo(function GrowthDistributionChart({
  history,
  visibleHistory,
  asTotalReturn,
}: {
  history: ChartPricePoint[];
  visibleHistory: ChartPricePoint[];
  asTotalReturn: boolean;
}) {
  const settings = useDistributionSettings("growthDistribution");
  const { months } = settings;
  const selectedHistory = settings.syncZoom ? visibleHistory : history;
  const growth = useMemo(() => calculateSlidingGrowth(selectedHistory, months), [selectedHistory, months]);
  const cagr = useMemo(() => calculateVisibleCagr(selectedHistory), [selectedHistory]);

  return (
    <DistributionChart
      title="Growth distribution"
      subtitle={`${months}-month annualized ${asTotalReturn ? "total returns" : "price growth"}`}
      description={`${months}-month annualized growth distribution`}
      axisLabel="Annualized growth"
      rangeHeading="Growth range"
      values={growth}
      marker={{ label: "CAGR", value: cagr === null || !Number.isFinite(cagr * 100) ? null : cagr * 100 }}
      settings={settings}
    />
  );
});
