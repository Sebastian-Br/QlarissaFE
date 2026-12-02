import { useRef, useState } from "react";

const COLLAPSED_HEIGHT_PX = 72;
const COLLAPSED_MASK =
  "linear-gradient(to bottom, #000 0px, #000 24px, rgb(0 0 0 / 0.55) 48px, rgb(0 0 0 / 0.2) 72px)";

export function BusinessSummary({ summary }: { summary: string }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const summaryRef = useRef<HTMLParagraphElement>(null);

  return (
    <div className="group mt-3 w-full max-w-4xl">
      <p
        id="business-summary"
        ref={summaryRef}
        style={{
          maxHeight: isExpanded
            ? `${summaryRef.current?.scrollHeight ?? COLLAPSED_HEIGHT_PX}px`
            : `${COLLAPSED_HEIGHT_PX}px`,
          maskImage: isExpanded ? "none" : COLLAPSED_MASK,
          WebkitMaskImage: isExpanded ? "none" : COLLAPSED_MASK,
        }}
        className="overflow-hidden text-sm leading-6 text-slate-300 transition-[max-height] duration-300 ease-in-out motion-reduce:transition-none"
      >
        {summary}
      </p>
      <button
        type="button"
        aria-label={isExpanded ? "Collapse business summary" : "Expand business summary"}
        aria-controls="business-summary"
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded((expanded) => !expanded)}
        className={`-ml-2 mt-1 cursor-pointer rounded px-2 py-0.5 text-sm font-medium text-sky-300 transition-[color,background-color,opacity] duration-200 hover:bg-sky-400/15 hover:text-sky-200 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/70 motion-reduce:transition-none ${
          isExpanded
            ? ""
            : "opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
        }`}
      >
        {isExpanded ? "Less" : "More"}
      </button>
    </div>
  );
}
