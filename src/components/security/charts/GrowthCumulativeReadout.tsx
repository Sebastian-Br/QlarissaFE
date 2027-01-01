const LABEL_WIDTH = 56;
const LABEL_HEIGHT = 16;
const CURSOR_GAP = 6;
// A dark halo keeps the bare text legible on top of the curve and bars.
const textHalo = "[text-shadow:0_0_3px_#020617,0_0_6px_#020617]";

/** Cursor value and the likelihoods on both sides of it, laid over the growth distribution plot. */
export function GrowthCumulativeReadout({
  fraction,
  plotWidth,
  keepClear,
  value,
  below,
  above,
}: {
  /** Horizontal cursor position as a fraction of the plot width. */
  fraction: number;
  plotWidth: number;
  /** Horizontal pixel range occupied by the hovered bucket's label. */
  keepClear: { start: number; end: number } | null;
  value: string;
  below: string;
  above: string;
}) {
  const cursor = fraction * plotWidth;
  const leftSide = Math.min(cursor, keepClear?.start ?? cursor) - CURSOR_GAP - LABEL_WIDTH;
  const rightSide = Math.max(cursor, keepClear?.end ?? cursor) + CURSOR_GAP;
  const fitsLeft = leftSide >= 0;
  const fitsRight = rightSide + LABEL_WIDTH <= plotWidth;
  // Near an edge, the label without room moves across the cursor and stacks on top of the other one.
  const stacked = CURSOR_GAP + LABEL_HEIGHT + 4;
  const labels = [
    { text: `< ${below}`, left: fitsLeft ? leftSide : rightSide, bottom: fitsLeft ? CURSOR_GAP : stacked, align: fitsLeft ? "justify-end" : "justify-start" },
    { text: `> ${above}`, left: fitsRight ? rightSide : leftSide, bottom: fitsRight ? CURSOR_GAP : stacked, align: fitsRight ? "justify-start" : "justify-end" },
  ];

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 tabular-nums">
      <span
        className={`absolute top-0 whitespace-nowrap text-xs font-semibold text-slate-100 ${textHalo}`}
        style={{ left: `${fraction * 100}%`, transform: `translateX(-${fraction * 100}%)` }}
      >
        {value}
      </span>
      {labels.map(({ text, left, bottom, align }) => (
        <span
          key={text[0]}
          className={`absolute flex items-center whitespace-nowrap text-xs font-semibold text-emerald-200 ${textHalo} ${align}`}
          style={{ left, bottom, width: LABEL_WIDTH, height: LABEL_HEIGHT }}
        >
          {text}
        </span>
      ))}
    </div>
  );
}
