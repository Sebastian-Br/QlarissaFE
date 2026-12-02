import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import { clientToPlotX, PLOT } from "@/lib/chart/plot";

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
}: {
  items: T[];
  chartRef: RefObject<HTMLDivElement | null>;
  indexAtPlotX?: (plotX: number, visibleItems: T[]) => number;
}): ChartViewportControls & { visibleItems: T[] } {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState(0);
  const [pointerPosition, setPointerPosition] = useState<ChartPointerPosition | null>(null);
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
      event.preventDefault();
      event.stopPropagation();
      if (!items.length) return;
      const factor = event.deltaY > 0 ? 0.75 : 1.33;
      const nextZoom = Math.max(1, Math.min(32, zoom * factor));
      const nextCount = Math.min(
        items.length,
        Math.max(2, Math.ceil(items.length / nextZoom)),
      );
      const box = chartRef.current?.getBoundingClientRect();
      if (box) setPointerPosition({ x: event.clientX, y: event.clientY, bounds: box });
      const plotX = box
        ? clientToPlotX(box, event.clientX)
        : PLOT.left + PLOT.width / 2;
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
