import { useEffect, useId, useState } from "react";
import { Info } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { isValidTotalReturnBaseValue } from "@/lib/totalReturn";

export const totalReturnHelp =
  "Shows the value of an investment that starts at the base value on the first visible date, with every dividend or payout reinvested into more of the security on the payout day. Uses average prices; excludes taxes and fees.";

export function TotalReturnSettings({
  enabled,
  baseValue,
  disabled,
  onEnabledChange,
  onBaseValueChange,
}: {
  enabled: boolean;
  baseValue: number;
  disabled?: boolean;
  onEnabledChange: (enabled: boolean) => void;
  onBaseValueChange: (value: number) => void;
}) {
  const helpId = useId();
  const [draft, setDraft] = useState(String(baseValue));
  const parsed = draft.trim() === "" ? Number.NaN : Number(draft);
  const invalid = !isValidTotalReturnBaseValue(parsed);

  useEffect(() => {
    setDraft(String(baseValue));
  }, [baseValue]);

  const commit = () => {
    if (invalid) {
      setDraft(String(baseValue));
      return;
    }
    if (parsed !== baseValue) onBaseValueChange(parsed);
  };

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-describedby={helpId}
          disabled={disabled}
          onClick={() => onEnabledChange(!enabled)}
          className={`h-8 flex-1 rounded-lg border px-3 text-xs font-semibold transition-all focus-visible:border-sky-400 disabled:cursor-not-allowed disabled:opacity-50 ${
            enabled
              ? "border-sky-400 bg-sky-400 text-slate-950"
              : "border-sky-200/15 bg-[#061d32] text-slate-300 hover:bg-sky-400/10 hover:text-sky-200"
          }`}
        >
          As total returns
        </button>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label="About total returns"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-sky-400/10 hover:text-sky-200 focus-visible:border-sky-400"
            >
              <Info size={15} />
            </button>
          </TooltipTrigger>
          <TooltipContent className="max-w-64 opacity-95">
            {totalReturnHelp}
          </TooltipContent>
        </Tooltip>
      </div>
      <span id={helpId} className="sr-only">
        {totalReturnHelp}
      </span>
      {enabled && (
        <label className="grid gap-1 text-xs font-medium text-slate-400">
          Base value
          <input
            aria-label="Total return base value"
            aria-invalid={invalid}
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") commit();
            }}
            className={`h-9 rounded-lg border bg-[#061d32] px-2 text-sm text-slate-100 outline-none transition-colors focus:border-sky-400 ${
              invalid ? "border-rose-400" : "border-sky-200/15"
            }`}
          />
          {invalid && (
            <span role="alert" className="text-rose-300">
              Enter a number greater than 0.
            </span>
          )}
        </label>
      )}
    </div>
  );
}
