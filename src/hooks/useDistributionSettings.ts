import { useDeviceProfile, useDisplaySetting } from "@/hooks/useDisplaySetting";

/** The persisted display settings of one distribution chart. */
export function useDistributionSettings(chart: "growthDistribution" | "drawdownDistribution") {
  const profile = useDeviceProfile();
  const [months, setMonths] = useDisplaySetting(profile, `chart.${chart}.windowMonths`);
  const [bandwidthTenths, setBandwidthTenths] = useDisplaySetting(profile, `chart.${chart}.bandwidthTenths`);
  const [showBuckets, setShowBuckets] = useDisplaySetting(profile, `chart.${chart}.showBuckets`);
  const [syncZoom, setSyncZoom] = useDisplaySetting(profile, `chart.${chart}.syncZoom`);
  return {
    months, setMonths,
    bandwidthTenths, setBandwidthTenths,
    showBuckets, setShowBuckets,
    syncZoom, setSyncZoom,
  };
}
