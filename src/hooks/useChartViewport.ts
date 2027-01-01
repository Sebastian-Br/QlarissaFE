import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import { clientToPlotX, isInsidePlot, PLOT } from "@/lib/chart/plot";

/** Wheel and scroll events closer together than this belong to one gesture. */
const GESTURE_GAP_MS = 300;

/** A brief squeeze and glow telling the user that the chart cannot zoom out further. */
function signalZoomLimit(chart: HTMLElement) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  chart.animate(
    [
      { transform: "scale(1)" },
      {
        transform: reducedMotion ? "scale(1)" : "scale(0.985)",
        borderColor: "rgb(56 189 248 / 0.7)",
        boxShadow: "inset 0 0 32px rgb(56 189 248 / 0.25)",
        offset: 0.4,
      },
      { transform: "scale(1)" },
    ],
    { duration: 350, easing: "ease-out" },
  );
}

export interface ChartPointerPosition {
  x: number;
  y: number;
  bounds: DOMRect;
}

export interface ChartViewportControls {
  pan: number;
  setPan: Dispatch<SetStateAction<number>>;
  pointCount: number;
  maxPan: number;
  pointerPosition: ChartPointerPosition | null;
  setPointerPosition: Dispatch<SetStateAction<ChartPointerPosition | null>>;
}

export function useChartViewport<T>({
  items,
  chartRef,
  indexAtPlotX,
  plot = PLOT,
}: {
  items: T[];
  chartRef: RefObject<HTMLDivElement | null>;
  indexAtPlotX?: (plotX: number, visibleItems: T[]) => number;
  /** The part of the chart surface in which the wheel zooms. */
  plot?: typeof PLOT;
}): ChartViewportControls & { visibleItems: T[] } {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState(0);
  const [pointerPosition, setPointerPosition] = useState<ChartPointerPosition | null>(null);
  const zoomLimit = useRef<{ refusedAt: number | null; pageScrolledAt: number }>({
    refusedAt: null,
    pageScrolledAt: -Infinity,
  });
  const pointCount = items.length
    ? Math.min(items.length, Math.max(2, Math.ceil(items.length / zoom)))
    : 0;
  const maxPan = Math.max(0, items.length - pointCount);
  const windowStart = Math.max(0, items.length - pointCount - pan);
  const visibleItems = useMemo(
    () => items.slice(windowStart, windowStart + pointCount),
    [items, pointCount, windowStart],
  );

  const handleWheel = useCallback(
    (event: WheelEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-chart-overlay]")) return;
      // Outside the plot the wheel scrolls the page.
      const box = chartRef.current?.getBoundingClientRect();
      if (!box || !isInsidePlot(box, event.clientX, event.clientY, plot)) return;
      const limit = zoomLimit.current;
      if (event.deltaY > 0 && pointCount >= items.length) {
        // The first gesture that tries to zoom out further is refused; later ones scroll the page.
        // A page scroll that merely passes over the chart is not such an attempt.
        if (event.timeStamp - limit.pageScrolledAt < GESTURE_GAP_MS) return;
        if (limit.refusedAt === null) signalZoomLimit(chartRef.current!);
        else if (event.timeStamp - limit.refusedAt >= GESTURE_GAP_MS) return;
        limit.refusedAt = event.timeStamp;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      limit.refusedAt = null;
      event.preventDefault();
      event.stopPropagation();
      if (!items.length) return;
      const factor = event.deltaY > 0 ? 0.75 : 1.33;
      const nextZoom = Math.max(1, Math.min(32, zoom * factor));
      const nextCount = Math.min(
        items.length,
        Math.max(2, Math.ceil(items.length / nextZoom)),
      );
      setPointerPosition({ x: event.clientX, y: event.clientY, bounds: box });
      const plotX = clientToPlotX(box, event.clientX);
      const localIndex = indexAtPlotX
        ? indexAtPlotX(plotX, visibleItems)
        : Math.round(
            ((plotX - PLOT.left) / PLOT.width) * Math.max(0, pointCount - 1),
          );
      const anchorRatio = localIndex / Math.max(1, pointCount - 1);
      const anchorIndex = windowStart + localIndex;
      const nextStart = Math.max(
        0,
        Math.min(
          items.length - nextCount,
          Math.round(anchorIndex - anchorRatio * (nextCount - 1)),
        ),
      );
      setZoom(nextZoom);
      setPan(items.length - nextCount - nextStart);
    },
    [
      chartRef,
      indexAtPlotX,
      items.length,
      plot,
      pointCount,
      visibleItems,
      windowStart,
      zoom,
    ],
  );

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.addEventListener("wheel", handleWheel, { passive: false });
    return () => chart.removeEventListener("wheel", handleWheel);
  }, [chartRef, handleWheel]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const onPageScroll = (event: Event) => {
      zoomLimit.current.pageScrolledAt = event.timeStamp;
    };
    // Leaving the chart makes the next attempt to zoom out further count as the first again.
    const onPointerLeave = () => {
      zoomLimit.current.refusedAt = null;
    };
    window.addEventListener("scroll", onPageScroll, { passive: true });
    chart.addEventListener("pointerleave", onPointerLeave);
    return () => {
      window.removeEventListener("scroll", onPageScroll);
      chart.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [chartRef]);

  return {
    visibleItems,
    pan,
    setPan,
    pointCount,
    maxPan,
    pointerPosition,
    setPointerPosition,
  };
}
