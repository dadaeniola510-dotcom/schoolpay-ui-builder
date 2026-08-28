import type { ComponentType, ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  hint,
  tone = "navy",
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: "navy" | "gold" | "emerald";
  className?: string;
}) {
  const accent =
    tone === "gold" ? "text-gold" : tone === "emerald" ? "text-emerald" : "text-foreground";
  return (
    <Card
      className={cn(
        "card-hover animate-load-fade gap-0 border-hairline bg-card p-5 shadow-card",
        className,
      )}
    >
      <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </div>
      <div className={cn("numeric mt-3 text-[27px] font-semibold leading-none", accent)}>
        {value}
      </div>
      {hint ? <div className="mt-2.5 text-xs text-muted-foreground">{hint}</div> : null}
    </Card>
  );
}

export function SectionCard({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card
      className={cn(
        "animate-load-fade gap-0 overflow-hidden border-hairline bg-card p-0 shadow-card",
        className,
      )}
    >
      {title ? (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline px-5 py-4">
          <div>
            <h2 className="font-display text-[17px] font-semibold">{title}</h2>
            {description ? (
              <p className="mt-1 text-sm text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      <div className="p-5">{children}</div>
    </Card>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="animate-soft-fade flex flex-col items-center rounded-xl border border-dashed border-hairline bg-secondary/40 px-6 py-12 text-center">
      <div className="rounded-full bg-gold-soft p-3">
        <Icon className="size-5 text-gold" />
      </div>
      <h3 className="font-display mt-4 text-[17px] font-semibold">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{description}</p>
      {actionLabel ? (
        <Button className="mt-5" onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}

type PillTone = "gold" | "emerald" | "slate" | "navy" | "danger";

const pillTones: Record<PillTone, string> = {
  gold: "bg-gold-soft text-gold-foreground border-gold/40",
  emerald: "bg-emerald-soft text-emerald border-emerald/30",
  slate: "bg-secondary text-muted-foreground border-hairline",
  navy: "bg-navy text-navy-foreground border-navy",
  danger: "bg-destructive/10 text-destructive border-destructive/30",
};

export function Pill({
  children,
  tone = "slate",
  className,
}: {
  children: ReactNode;
  tone?: PillTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-[0.08em]",
        pillTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Money({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("numeric", className)}>₦{value.toLocaleString("en-NG")}</span>
  );
}

export function DataToggleNote({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-hairline bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
      {children}
    </div>
  );
}
