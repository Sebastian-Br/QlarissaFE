import type { ReactNode } from "react";
import { layoutNotificationOrbit } from "@/lib/notificationOrbit";

interface NotificationOrbitProps {
  /** The number of notifications; one glowing dot per notification, at most eight. */
  count: number;
  /** Distance of the dots from the center, in pixels. */
  radius?: number;
  children: ReactNode;
}

/**
 * Surrounds its child (usually an icon button) with small glowing dots, one per notification, evenly spaced around it.
 * The ring slowly turns; with reduced motion it stays still. The dots are decorative; describe the count in the child's
 * accessible name.
 */
export function NotificationOrbit({ count, radius = 21, children }: NotificationOrbitProps) {
  const { dots, isOverflowing, countLabel } = layoutNotificationOrbit(count, radius);

  return (
    <span className="relative inline-grid place-items-center">
      {children}
      {dots.length > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0 motion-safe:animate-[notification-orbit_36s_linear_infinite]"
        >
          {dots.map((dot) => (
            <span
              key={dot.angleDegrees}
              className="absolute h-[5px] w-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-sky-100/80 bg-sky-300 shadow-[0_0_6px_2px_rgba(56,189,248,0.7)] motion-safe:animate-[notification-dot-pulse_2.8s_ease-in-out_infinite]"
              style={{ left: dot.x, top: dot.y, animationDelay: `${(dot.angleDegrees / 360) * 2.8}s` }}
            />
          ))}
        </span>
      )}
      {isOverflowing && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-2.5 -top-2.5 rounded-full border border-sky-300/40 bg-[#08243d] px-1 !text-[9px] font-semibold leading-[14px] text-sky-200 shadow-[0_0_8px_rgba(56,189,248,0.35)]"
        >
          {countLabel}
        </span>
      )}
    </span>
  );
}
