import { memo, useMemo } from "react";
import { useDistributionSettings } from "@/hooks/useDistributionSettings";
import { useWindowValues } from "@/hooks/useWindowValues";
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
  const { months, syncZoom } = settings;
  const growth = useWindowValues(calculateSlidingGrowth, history, visibleHistory, months, syncZoom);
  const selectedHistory = syncZoom ? visibleHistory : history;
  const cagr = useMemo(() => calculateVisibleCagr(selectedHistory), [selectedHistory]);

  return (
    <DistributionChart
      title="Growth distribution"
      subtitle={`${months}-month annualized ${asTotalReturn ? "total returns" : "price growth"}`}
      description={`${months}-month annualized growth distribution`}
      axisLabel="Annualized growth"
      rangeHeading="Growth range"
      values={growth}
      zeroLine
      marker={{ label: "CAGR", value: cagr === null || !Number.isFinite(cagr * 100) ? null : cagr * 100 }}
      settings={settings}
    />
  );
});
