import { useEffect, useRef } from "react";

import { useFineDevice, useMotionEnabled } from "@/hooks/use-motion-prefs";

/**
 * A static, CSS-only composition of the SchoolPay Lite dashboard.
 * No API calls, no charts library — just design-token surfaces that
 * communicate "this is a real working platform" at a glance.
 */
export function ProductShowcase() {
  const motion = useMotionEnabled();
  const fine = useFineDevice();

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const floatRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const float = floatRef.current;
    if (!wrap || !float || !motion || !fine) return;

    let raf = 0;
    let tx = 0;
    let ty = 0;

    const apply = () => {
      raf = 0;
      if (float) {
        float.style.transform = `translate3d(${(tx * 12).toFixed(1)}px, ${(ty * 12).toFixed(1)}px, 0)`;
      }
    };

    const onMove = (e: PointerEvent) => {
      const r = wrap!.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width - 0.5;
      ty = (e.clientY - r.top) / r.height - 0.5;
      if (!raf) raf = requestAnimationFrame(apply);
    };

    const onLeave = () => {
      tx = 0;
      ty = 0;
      if (!raf) raf = requestAnimationFrame(apply);
    };

    wrap.addEventListener("pointermove", onMove, { passive: true });
    wrap.addEventListener("pointerleave", onLeave);

    return () => {
      wrap.removeEventListener("pointermove", onMove);
      wrap.removeEventListener("pointerleave", onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [motion, fine]);

  return (
    <div ref={wrapRef} className="relative w-full">
      {/* Main dashboard panel */}
      <div
        className="relative overflow-hidden rounded-2xl border border-border bg-card shadow-lift"
        style={{ perspective: "1000px" }}
      >
        {/* Window chrome bar */}
        <div className="flex items-center gap-2 border-b border-border bg-secondary px-4 py-3">
          <div className="flex gap-1.5">
            <span className="size-2.5 rounded-full bg-destructive/40" />
            <span className="size-2.5 rounded-full bg-brass/50" />
            <span className="size-2.5 rounded-full bg-emerald/40" />
          </div>
          <span className="numeric ml-2 text-xs text-muted-foreground">schoolpaylite.com.ng / dashboard</span>
        </div>

        {/* Dashboard body */}
        <div className="p-4 sm:p-5">
          {/* Greeting + term */}
          <div className="flex items-center justify-between">
            <div>
              <p className="font-display text-sm font-semibold text-foreground sm:text-base">Good morning, Principal</p>
              <p className="text-xs text-muted-foreground">First Term · 2025/2026 Session</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald/30 bg-emerald-soft/40 px-2.5 py-1 text-xs font-medium text-emerald">
              <span className="size-1.5 rounded-full bg-emerald" /> Trial · 9 days left
            </span>
          </div>

          {/* Stat cards */}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <StatCard label="Fees Collected" value="₦2.4M" trend="+12%" tone="brass" />
            <StatCard label="Attendance" value="94%" trend="+3%" tone="emerald" />
            <StatCard label="Active Students" value="386" trend="+8" tone="navy" />
            <StatCard label="Pending Payments" value="22" trend="−5" tone="slate" />
          </div>

          {/* Mini bar chart */}
          <div className="mt-3 rounded-xl border border-border bg-background p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-foreground">Fee Collection · This Term</p>
              <span className="numeric text-xs text-muted-foreground">12 weeks</span>
            </div>
            <div className="mt-3 flex items-end gap-1.5" style={{ height: 72 }}>
              {[35, 48, 40, 62, 55, 70, 58, 80, 65, 90, 78, 95].map((h, i) => (
                <div
                  key={i}
                  className="flex-1 rounded-t"
                  style={{
                    height: `${h}%`,
                    background: i >= 9
                      ? "var(--color-brass)"
                      : `color-mix(in oklab, var(--color-brass) ${40 + h * 0.4}%, transparent)`,
                  }}
                />
              ))}
            </div>
            <div className="mt-1.5 flex justify-between">
              <span className="numeric text-[10px] text-muted-foreground">W1</span>
              <span className="numeric text-[10px] text-muted-foreground">W6</span>
              <span className="numeric text-[10px] text-muted-foreground">W12</span>
            </div>
          </div>

          {/* Recent payments list */}
          <div className="mt-3 space-y-2">
            <p className="text-xs font-medium text-foreground">Recent Payments</p>
            {[
              { name: "Adaeze Okoro", cls: "JSS 2A", amt: "₦45,000", method: "Paystack" },
              { name: "Bola Adeyemi", cls: "Pri 5", amt: "₦30,000", method: "Bank transfer" },
              { name: "Chidi Eze", cls: "SSS 1B", amt: "₦52,000", method: "Paystack" },
            ].map((p) => (
              <div key={p.name} className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-foreground">{p.name}</p>
                  <p className="text-[11px] text-muted-foreground">{p.cls} · {p.method}</p>
                </div>
                <span className="numeric text-xs font-medium text-emerald">{p.amt}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Floating AI card — parallax element */}
      <div
        ref={floatRef}
        className="absolute -bottom-5 left-0 w-52 rounded-xl border border-border bg-card p-3.5 shadow-raised transition-transform duration-300 sm:-left-6 sm:w-64"
      >
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-lg bg-navy text-brass">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a7 7 0 0 0-7 7c0 2.38 1.19 4.47 3 5.74V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.26c1.81-1.27 3-3.36 3-5.74a7 7 0 0 0-7-7Z"/><line x1="9" x2="15" y1="21" y2="21"/></svg>
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground">AI Study Assistant</p>
            <p className="text-[10px] text-muted-foreground">Tutor mode</p>
          </div>
        </div>
        <div className="mt-2.5 space-y-1.5">
          <p className="rounded-lg rounded-br-sm bg-navy px-2.5 py-1.5 text-[11px] text-parchment">
            Explain photosynthesis in a simple way.
          </p>
          <p className="rounded-lg rounded-tl-sm border border-border bg-background px-2.5 py-1.5 text-[11px] text-foreground">
            Plants make food using sunlight, water and carbon dioxide…
          </p>
        </div>
      </div>

      {/* Floating attendance badge */}
      <div
        className="absolute -top-4 -right-3 hidden rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-raised sm:block"
      >
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-lg bg-emerald-soft/60 text-emerald">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
          </span>
          <div>
            <p className="text-xs font-semibold text-foreground">94% Present</p>
            <p className="numeric text-[10px] text-muted-foreground">Today · 8:05 AM</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  trend,
  tone,
}: {
  label: string;
  value: string;
  trend: string;
  tone: "brass" | "emerald" | "navy" | "slate";
}) {
  const accent = {
    brass: "text-brass",
    emerald: "text-emerald",
    navy: "text-navy",
    slate: "text-slate",
  }[tone];

  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="numeric text-lg font-semibold text-foreground">{value}</span>
        <span className={`numeric text-[11px] ${accent}`}>{trend}</span>
      </div>
    </div>
  );
}

export default ProductShowcase;
