import { useRef, type PointerEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import { useFineDevice, useMotionEnabled } from "@/hooks/use-motion-prefs";

const MAX_DEG = 7; // within the 6–8deg brief

/**
 * Cursor-driven 3D tilt with a spring-like reset.
 * Pure CSS transforms + pointer events — no animation dependency.
 * Disabled on touch/narrow devices and under prefers-reduced-motion.
 */
export function TiltCard({
  children,
  className,
  glare = true,
}: {
  children: ReactNode;
  className?: string;
  glare?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const motion = useMotionEnabled();
  const fine = useFineDevice();
  const active = motion && fine;

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || !active) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.transition = "transform 90ms linear";
    el.style.transform = `perspective(900px) rotateX(${(-py * MAX_DEG * 2).toFixed(2)}deg) rotateY(${(px * MAX_DEG * 2).toFixed(2)}deg) translateZ(6px)`;
    el.style.setProperty("--glare-x", `${((px + 0.5) * 100).toFixed(1)}%`);
    el.style.setProperty("--glare-y", `${((py + 0.5) * 100).toFixed(1)}%`);
    el.style.setProperty("--glare-o", "1");
  };

  const onLeave = () => {
    const el = ref.current;
    if (!el) return;
    // Spring-like settle back to rest.
    el.style.transition = "transform 700ms cubic-bezier(0.16, 1.4, 0.3, 1)";
    el.style.transform = "perspective(900px) rotateX(0deg) rotateY(0deg) translateZ(0)";
    el.style.setProperty("--glare-o", "0");
  };

  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      className={cn("tilt-surface will-change-transform", glare && "tilt-glare", className)}
    >
      {children}
    </div>
  );
}

export default TiltCard;
