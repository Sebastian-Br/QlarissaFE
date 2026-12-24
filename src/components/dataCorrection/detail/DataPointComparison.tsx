import { compareDataPoints, formatSplitRatio, type FieldComparison } from "@/lib/dataCorrectionDetail";
import { formatDate } from "@/lib/formatting";
import type { CorrectionDataByKind, CorrectionKind, CorrectionOperation } from "@/models/DataCorrection";

type AnyDataPoint = CorrectionDataByKind[CorrectionKind];

const valueFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 });

function formatValue(field: FieldComparison, value: string | number | null): string {
  if (value === null) return "—";
  if (field.type === "date") return formatDate(String(value));
  return field.type === "ratio" ? formatSplitRatio(Number(value)) : valueFormatter.format(Number(value));
}

/**
 * The original (or another stored) data point next to a proposal; changed fields are highlighted. The original is missing for a reported
 * missing data point, and the proposal is missing for a deletion.
 */
export function DataPointComparison({
  kind,
  original,
  proposed,
  operation,
  originalLabel = "Original",
  proposedLabel,
  caption,
}: {
  kind: CorrectionKind;
  original: AnyDataPoint | null;
  proposed: AnyDataPoint | null;
  operation: CorrectionOperation;
  /** The label of the left column, e.g. "Stored when revised" when a revision is compared with its own base data. */
  originalLabel?: string;
  proposedLabel: string;
  caption: string;
}) {
  const fields = compareDataPoints(kind, original, operation === "delete" ? null : proposed);

  return (
    <div className="overflow-x-auto rounded-xl border border-sky-200/10 bg-slate-950/40">
      <table className="w-full min-w-[20rem] border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-sky-100/10 !text-xs uppercase tracking-wider text-slate-500">
            <th scope="col" className="px-4 py-2 font-medium">Field</th>
            <th scope="col" className="px-4 py-2 font-medium">
              {originalLabel}{original === null && <span className="ml-1.5 normal-case tracking-normal text-amber-300/90">(missing)</span>}
            </th>
            <th scope="col" className="px-4 py-2 font-medium">
              {proposedLabel}
              {operation === "delete" && <span className="ml-1.5 normal-case tracking-normal text-rose-300/90">(delete)</span>}
            </th>
          </tr>
        </thead>
        <tbody>
          {fields.map((field) => {
            const highlight = field.isChanged && original !== null && operation !== "delete";
            return (
              <tr key={field.key} className={`border-b border-sky-100/5 last:border-b-0 ${highlight ? "bg-sky-400/[0.07]" : ""}`}>
                <th scope="row" className="whitespace-nowrap px-4 py-2 font-medium text-slate-400">
                  {field.label}
                  {highlight && <span className="sr-only"> (changed)</span>}
                </th>
                <td className={`whitespace-nowrap px-4 py-2 tabular-nums ${highlight ? "text-slate-500 line-through decoration-slate-500/60" : "text-slate-300"}`}>
                  {formatValue(field, field.original)}
                </td>
                <td
                  className={`whitespace-nowrap px-4 py-2 tabular-nums ${
                    operation === "delete"
                      ? "text-rose-300/80"
                      : highlight
                        ? "font-semibold text-sky-200"
                        : original === null
                          ? "font-medium text-emerald-200"
                          : "text-slate-300"
                  }`}
                >
                  {operation === "delete" ? "removed" : formatValue(field, field.proposed)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
