import { memo, useMemo } from "react";
import { useDistributionSettings } from "@/hooks/useDistributionSettings";
import { calculateSlidingDrawdowns, median } from "@/lib/chart/distribution";
import type { ChartPricePoint } from "@/lib/totalReturn";
import { DistributionChart } from "./DistributionChart";

export const DrawdownDistributionChart = memo(function DrawdownDistributionChart({
  history,
  visibleHistory,
  asTotalReturn,
}: {
  history: ChartPricePoint[];
  visibleHistory: ChartPricePoint[];
  asTotalReturn: boolean;
}) {
  const settings = useDistributionSettings("drawdownDistribution");
  const { months } = settings;
  const selectedHistory = settings.syncZoom ? visibleHistory : history;
  // A point's average is the daily average price, or the total-return value on that basis.
  const drawdowns = useMemo(() => calculateSlidingDrawdowns(selectedHistory, months), [selectedHistory, months]);
  const medianDrawdown = useMemo(() => median(drawdowns), [drawdowns]);

  return (
    <DistributionChart
      title="Drawdown distribution"
      subtitle={`${months}-month maximum drawdowns of ${asTotalReturn ? "total returns" : "average prices"}`}
      description={`${months}-month maximum drawdown distribution`}
      axisLabel="Maximum drawdown"
      rangeHeading="Drawdown range"
      values={drawdowns}
      upperBound={0}
      cumulative
      marker={{ label: "Median", value: medianDrawdown }}
      settings={settings}
    />
  );
});
