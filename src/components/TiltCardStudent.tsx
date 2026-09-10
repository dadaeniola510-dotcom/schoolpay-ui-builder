import { useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const MAX_DEG = 7;

/**
 * Subtle cursor-driven 3D tilt. Pure CSS transforms, spring-ish return on
 * leave. Disabled by the prefers-reduced-motion rule in styles.css.
 */
export function TiltCard({
  children,
  className,
  innerClassName,
}: {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
}) {
  const inner = useRef<HTMLDivElement>(null);

  const move = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = inner.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.transition = "transform 90ms linear";
    el.style.transform = `rotateY(${px * MAX_DEG * 2}deg) rotateX(${-py * MAX_DEG * 2}deg) translateZ(6px)`;
  };

  const leave = () => {
    const el = inner.current;
    if (!el) return;
    el.style.transition = "transform 420ms cubic-bezier(0.22, 1.4, 0.36, 1)";
    el.style.transform = "rotateY(0deg) rotateX(0deg) translateZ(0)";
  };

  return (
    <div className={cn("tilt-scene", className)} onMouseMove={move} onMouseLeave={leave}>
      <div ref={inner} className={cn("tilt-inner h-full", innerClassName)}>
        {children}
      </div>
    </div>
  );
}
