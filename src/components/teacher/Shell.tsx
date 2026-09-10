import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl leading-tight tracking-tight text-ink-navy">{title}</h1>
        {description ? (
          <p className="mt-2 max-w-2xl text-sm text-slate-muted">{description}</p>
        ) : null}
      </div>
      {action}
    </header>
  );
}

export function Panel({
  title,
  hint,
  action,
  children,
  className = "",
}: {
  title?: string;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-hairline bg-pure-white shadow-card ${className}`}
    >
      {title ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-6 py-4">
          <div>
            <h2 className="font-display text-lg text-ink-navy">{title}</h2>
            {hint ? <p className="mt-1 text-xs text-slate-muted">{hint}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      <div className="p-6">{children}</div>
    </section>
  );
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
    <div className="flex flex-col items-center rounded-xl border border-dashed border-hairline bg-parchment/60 px-6 py-12 text-center">
      <div className="mb-4 flex size-10 items-center justify-center rounded-full bg-brass/15 font-display text-lg text-brass">
        +
      </div>
      <h3 className="font-display text-base text-ink-navy">{title}</h3>
      <p className="mt-2 max-w-sm text-sm text-slate-muted">{body}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Notice({ children, tone = "info", className = "" }: { children: ReactNode; tone?: "info" | "gold"; className?: string }) {
  const styles =
    tone === "gold"
      ? "border-brass/35 bg-brass/10 text-ink-navy"
      : "border-hairline bg-parchment text-slate-muted";
  return (
    <p className={`rounded-xl border px-4 py-3 text-xs leading-relaxed ${styles} ${className}`}>{children}</p>
  );
}

export function Mono({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`font-numeric ${className}`}>{children}</span>;
}

export function LockedCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-hairline bg-pure-white/70 p-10 text-center shadow-card">
      <h2 className="font-display text-xl text-ink-navy">{title}</h2>
      <p className="mx-auto mt-3 max-w-md text-sm text-slate-muted">{body}</p>
    </div>
  );
}
