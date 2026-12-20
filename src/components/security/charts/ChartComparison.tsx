import { calculateChartComparison, comparisonLineGeometry } from "@/lib/chart/comparison";
import type { ChartPricePoint } from "@/lib/totalReturn";
import type { HoverAnchor } from "./ChartHover";

const signedPercent = new Intl.NumberFormat(undefined, {
  style: "percent",
  signDisplay: "exceptZero",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const signedNumber = new Intl.NumberFormat(undefined, {
  signDisplay: "exceptZero",
  maximumFractionDigits: 2,
});

export function ChartComparison({
  first,
  second,
  currency,
  asTotalReturn,
}: {
  first: { point: ChartPricePoint; anchor: HoverAnchor };
  second: { point: ChartPricePoint; anchor: HoverAnchor };
  currency: string | undefined;
  asTotalReturn: boolean;
}) {
  const comparison = calculateChartComparison(first.point, second.point);
  if (!comparison) return null;
  const line = comparisonLineGeometry(first.anchor, second.anchor);
  const cagr = comparison.cagr === null ? "N/A" : signedPercent.format(comparison.cagr);
  const amount = comparison.absoluteGain === null
    ? "N/A"
    : `${signedNumber.format(comparison.absoluteGain)}${asTotalReturn ? " points" : currency ? ` ${currency}` : ""}`;
  const relative = comparison.relativeGain === null ? "" : ` (${signedPercent.format(comparison.relativeGain)})`;

  return (
    <div
      className="pointer-events-none absolute z-[5] h-0"
      style={{ left: line.x, top: line.y, width: line.length, transform: `translate(-50%, -50%) rotate(${line.angle}deg)` }}
    >
      <div
        aria-hidden="true"
        className="absolute left-0 top-0 h-px w-full bg-sky-100 shadow-[0_0_6px_2px_rgba(56,189,248,0.5)] motion-safe:animate-[chart-comparison-line_350ms_ease-out_both]"
        style={{ transformOrigin: first.anchor.x <= second.anchor.x ? "left" : "right" }}
      />
      <div
        className="absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap text-xs font-semibold text-sky-100 motion-safe:animate-[chart-comparison-label_350ms_ease-out_both]"
        style={{ textShadow: "0 1px 5px #02182c, 0 0 8px #02182c" }}
      >
        CAGR {cagr}
      </div>
      <div
        className="absolute left-1/2 top-2 -translate-x-1/2 whitespace-nowrap text-xs font-medium text-sky-100 motion-safe:animate-[chart-comparison-label_350ms_ease-out_both]"
        style={{ textShadow: "0 1px 5px #02182c, 0 0 8px #02182c" }}
      >
        {amount}{relative}
      </div>
    </div>
  );
}
