import { useLayoutEffect, useState, type RefObject } from "react";
import type { Rect } from "@/lib/dashboardLayout";

const DASHBOARD_OBSTACLE_ATTRIBUTE = "data-dashboard-obstacle";

export interface DashboardGeometry {
  canvasWidth: number;
  obstacles: Rect[];
}

function sameGeometry(left: DashboardGeometry, right: DashboardGeometry): boolean {
  return (
    left.canvasWidth === right.canvasWidth &&
    left.obstacles.length === right.obstacles.length &&
    left.obstacles.every((rect, index) => {
      const other = right.obstacles[index];
      return rect.x === other.x && rect.y === other.y && rect.width === other.width && rect.height === other.height;
    })
  );
}

/**
 * Measures the canvas width and the default-state rectangles of fixed dashboard elements, which mark
 * themselves with the obstacle attribute. Rectangles are relative to the canvas' top-left corner.
 */
export function useDashboardGeometry(canvasRef: RefObject<HTMLElement | null>): DashboardGeometry {
  const [geometry, setGeometry] = useState<DashboardGeometry>({ canvasWidth: 0, obstacles: [] });

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const measure = () => {
      const origin = canvas.getBoundingClientRect();
      const obstacles = Array.from(
        canvas.querySelectorAll<HTMLElement>(`[${DASHBOARD_OBSTACLE_ATTRIBUTE}]`),
      )
        .map((element) => element.getBoundingClientRect())
        .filter((rect) => rect.width > 0 && rect.height > 0)
        .map((rect) => ({
          x: Math.round(rect.left - origin.left),
          y: Math.round(rect.top - origin.top),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        }));
      const next = { canvasWidth: Math.floor(canvas.clientWidth), obstacles };
      setGeometry((current) => (sameGeometry(current, next) ? current : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    canvas
      .querySelectorAll<HTMLElement>(`[${DASHBOARD_OBSTACLE_ATTRIBUTE}]`)
      .forEach((element) => observer.observe(element));
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [canvasRef]);

  return geometry;
}
