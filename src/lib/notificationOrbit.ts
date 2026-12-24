/** The most dots the notification orbit shows; larger counts are shown as this many dots plus an "8+" label. */
export const MAX_ORBIT_DOTS = 8;

export interface OrbitDot {
  /** Offset from the orbit's center, in the same unit as the radius. Positive y points down (screen coordinates). */
  x: number;
  y: number;
  /** Clockwise angle from 12 o'clock, in degrees. */
  angleDegrees: number;
}

export interface NotificationOrbitLayout {
  dots: OrbitDot[];
  /** True when there are more notifications than dots. */
  isOverflowing: boolean;
  /** Short count text such as "3" or "8+"; empty when there is nothing to show. */
  countLabel: string;
}

/**
 * Places one dot per notification, evenly spaced around a circle (360° / number of dots), starting at 12 o'clock and
 * going clockwise. At most MAX_ORBIT_DOTS dots are placed. Invalid or non-positive counts produce no dots.
 */
export function layoutNotificationOrbit(count: number, radius: number): NotificationOrbitLayout {
  const notificationCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  const dotCount = Math.min(notificationCount, MAX_ORBIT_DOTS);
  const step = dotCount > 0 ? 360 / dotCount : 0;

  const dots = Array.from({ length: dotCount }, (_, index): OrbitDot => {
    const angleDegrees = index * step;
    const angleRadians = (angleDegrees * Math.PI) / 180;
    return {
      x: roundOffset(radius * Math.sin(angleRadians)),
      y: roundOffset(-radius * Math.cos(angleRadians)),
      angleDegrees,
    };
  });

  const isOverflowing = notificationCount > MAX_ORBIT_DOTS;
  return {
    dots,
    isOverflowing,
    countLabel: notificationCount === 0 ? "" : isOverflowing ? `${MAX_ORBIT_DOTS}+` : String(notificationCount),
  };
}

/** Removes floating-point noise such as 6.1e-16, so dots on an axis are exactly on it. */
function roundOffset(value: number): number {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}
