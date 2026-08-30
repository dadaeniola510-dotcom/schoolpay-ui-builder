import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

/** Scroll-triggered fade/slide-in wrapper. */
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={cn("spl-reveal", className)}
      data-visible={visible ? "true" : "false"}
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

/** Animated number count-up; re-runs whenever `value` changes. */
export function CountUp({
  value,
  format,
  className,
  duration = 1100,
}: {
  value: number;
  format?: (n: number) => string;
  className?: string;
  duration?: number;
}) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      fromRef.current = value;
      return;
    }
    const from = fromRef.current;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (value - from) * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
      else fromRef.current = value;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration, reduced]);

  return (
    <span className={cn("font-mono tabular-nums", className)}>
      {format ? format(display) : Math.round(display).toLocaleString("en-NG")}
    </span>
  );
}

/** Signature scalloped 12-petal verified badge. */
export function VerifiedBadge({
  className,
  ringClassName = "text-brass",
  markClassName = "text-navy",
}: {
  className?: string;
  ringClassName?: string;
  markClassName?: string;
}) {
  const petals = Array.from({ length: 12 }, (_, i) => i);
  return (
    <svg viewBox="0 0 48 48" className={cn("h-8 w-8", className)} aria-hidden="true">
      <g className={ringClassName} fill="currentColor">
        {petals.map((i) => {
          const angle = (i * 360) / 12;
          const rad = (angle * Math.PI) / 180;
          return (
            <circle key={i} cx={24 + Math.cos(rad) * 11} cy={24 + Math.sin(rad) * 11} r="7.6" />
          );
        })}
        <circle cx="24" cy="24" r="16" />
      </g>
      <path
        className={markClassName}
        d="M16.5 24.4l5.2 5.1 9.9-10.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SectionHeading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 sm:flex sm:justify-between">
      <div className="min-w-0">
        <h2 className="font-display text-xl text-navy sm:text-2xl">{title}</h2>
        {subtitle ? <p className="mt-1 text-sm text-slate">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
  icon,
}: {
  title: string;
  body: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate/30 bg-white/60 px-6 py-12 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-parchment text-brass">
        {icon ?? <VerifiedBadge className="h-7 w-7" />}
      </div>
      <p className="font-display text-lg text-navy">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-slate">{body}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function StatusPill({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "good" | "warn" | "bad" | "gold";
}) {
  const tones: Record<string, string> = {
    neutral: "bg-slate/10 text-slate",
    good: "bg-emerald/10 text-emerald",
    warn: "bg-brass/15 text-brass",
    bad: "bg-destructive/10 text-destructive",
    gold: "bg-brass text-navy",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium",
        tones[tone],
      )}
    >
      {label}
    </span>
  );
}
