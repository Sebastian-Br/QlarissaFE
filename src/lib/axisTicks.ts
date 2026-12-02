/** Rounds a tick value to three significant digits so small scales keep distinct ticks. */
export function roundTickValue(value: number): number {
  if (!Number.isFinite(value) || value === 0) return value;
  const magnitude = Math.floor(Math.log10(Math.abs(value)));
  const factor = 10 ** (2 - magnitude);
  return Math.round(value * factor) / factor;
}

/** Formats a tick label with enough fraction digits to stay distinguishable at small magnitudes. */
export function formatTickValue(value: number): string {
  if (!Number.isFinite(value)) return "";
  const abs = Math.abs(value);
  const digits = abs >= 100 || abs === 0 ? 0 : Math.min(8, 2 - Math.floor(Math.log10(abs)));
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(value);
}
