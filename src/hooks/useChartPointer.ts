import { useMemo, useRef, type PointerEvent } from "react";
import type { ChartViewportControls } from "./useChartViewport";

const CLICK_DISTANCE_PX = 5;

export function useChartPointer<H>({
  viewport,
  axisWidth,
  getHover,
  onTap,
}: {
  viewport: ChartViewportControls;
  axisWidth: number;
  getHover: (clientX: number, clientY: number, bounds: DOMRect) => H | null;
  onTap?: (hover: H | null) => void;
}) {
  const dragRef = useRef<{ x: number; pan: number } | null>(null);
  const { pointerPosition, setPointerPosition, setPan, pointCount, maxPan, pan } = viewport;
  const hovered = useMemo(
    () => pointerPosition
      ? getHover(pointerPosition.x, pointerPosition.y, pointerPosition.bounds)
      : null,
    [getHover, pointerPosition],
  );

  const updatePointer = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    setPointerPosition({ x: event.clientX, y: event.clientY, bounds });
    return bounds;
  };

  return {
    hovered,
    pointerHandlers: {
      onPointerLeave: () => {
        setPointerPosition(null);
      },
      onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
        updatePointer(event);
        if (!dragRef.current) return;
        const pointDelta = Math.round(
          ((event.clientX - dragRef.current.x) / axisWidth) * (pointCount - 1),
        );
        setPan(
          Math.max(0, Math.min(maxPan, dragRef.current.pan + pointDelta)),
        );
      },
      onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
        event.preventDefault();
        updatePointer(event);
        dragRef.current = { x: event.clientX, pan };
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerUp: (event: PointerEvent<HTMLDivElement>) => {
        event.preventDefault();
        const bounds = updatePointer(event);
        const next = getHover(event.clientX, event.clientY, bounds);
        const wasClick =
          dragRef.current &&
          Math.abs(event.clientX - dragRef.current.x) < CLICK_DISTANCE_PX;
        dragRef.current = null;
        if (wasClick) onTap?.(next);
        event.currentTarget.releasePointerCapture(event.pointerId);
      },
    },
  };
}
