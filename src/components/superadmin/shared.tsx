import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Panel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-card shadow-card",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-2xl font-semibold text-foreground">{title}</h1>
        {description ? (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

const chipTones: Record<string, string> = {
  gold: "border-brass-gold/40 bg-brass-gold/12 text-brass-gold",
  emerald: "border-deep-emerald/30 bg-deep-emerald/10 text-deep-emerald",
  slate: "border-slate/30 bg-slate/10 text-slate",
  navy: "border-ink-navy/20 bg-ink-navy/8 text-ink-navy",
};

export function Chip({
  children,
  tone = "slate",
  className,
}: {
  children: ReactNode;
  tone?: keyof typeof chipTones;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        chipTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function statusTone(status: string): keyof typeof chipTones {
  if (status === "Active" || status === "Approved") return "emerald";
  if (status === "Trial" || status === "New" || status === "Pending") return "gold";
  return "slate";
}

export function tierTone(tier: string): keyof typeof chipTones {
  if (tier === "Verified") return "emerald";
  if (tier === "Provisional") return "gold";
  return "slate";
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
      <div className="mb-1 h-10 w-10 rounded-full border border-dashed border-slate/40" />
      <p className="font-display text-base font-semibold text-foreground">{title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{body}</p>
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

/** Mock document / proof thumbnail — no real files in this pass. */
export function DocThumb({ label, sub }: { label: string; sub?: string }) {
  return (
    <div className="flex h-full w-full flex-col justify-between rounded-xl border border-border bg-parchment p-3 text-left">
      <div className="space-y-1.5">
        <div className="h-1.5 w-2/3 rounded-full bg-slate/25" />
        <div className="h-1.5 w-full rounded-full bg-slate/15" />
        <div className="h-1.5 w-5/6 rounded-full bg-slate/15" />
        <div className="h-1.5 w-1/2 rounded-full bg-slate/15" />
      </div>
      <div>
        <p className="text-xs font-medium text-foreground">{label}</p>
        {sub ? <p className="num text-[11px] text-muted-foreground">{sub}</p> : null}
      </div>
    </div>
  );
}
