import { Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import { VerifiedBadge } from "@/components/brand/VerifiedBadgeHome";
import { Reveal } from "@/components/motion/Reveal";
import { useFineDevice, useMotionEnabled } from "@/hooks/use-motion-prefs";

type Shape = {
  /** Position + size utilities on the parallax wrapper. */
  className: string;
  /** Colour + shape utilities on the drifting inner surface. */
  tone: string;
  depth: number;
  style: React.CSSProperties;
};

const SHAPES: Shape[] = [
  {
    className: "left-[4%] top-[14%] size-40 rounded-[2rem] sm:size-56",
    tone: "bg-brass/15",
    depth: 26,
    style: { "--drift-dur": "17s", "--drift-delay": "0s" } as React.CSSProperties,
  },
  {
    className: "right-[6%] top-[8%] size-32 rounded-full sm:size-44",
    tone: "bg-emerald/12",
    depth: -34,
    style: { "--drift-dur": "21s", "--drift-delay": "-4s" } as React.CSSProperties,
  },
  {
    className: "right-[20%] bottom-[10%] size-28 rounded-[1.75rem] sm:size-40",
    tone: "bg-primary/10",
    depth: 18,
    style: { "--drift-dur": "24s", "--drift-delay": "-9s" } as React.CSSProperties,
  },
  {
    className: "left-[18%] bottom-[6%] size-24 rounded-full sm:size-32",
    tone: "bg-brass/12",
    depth: -20,
    style: { "--drift-dur": "19s", "--drift-delay": "-2s" } as React.CSSProperties,
  },
];


export function Hero() {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const motion = useMotionEnabled();
  const fine = useFineDevice();

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer || !motion) return;

    let raf = 0;
    let px = 0;
    let py = 0;
    let scroll = 0;

    const apply = () => {
      raf = 0;
      const nodes = layer.querySelectorAll<HTMLElement>("[data-depth]");
      nodes.forEach((n) => {
        const d = Number(n.dataset["depth"] ?? 0) / 100;
        n.style.setProperty(
          "--parallax",
          `translate3d(${(px * d * 40).toFixed(1)}px, ${(py * d * 40 + scroll * d * 0.35).toFixed(1)}px, 0)`,
        );
      });
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(apply);
    };

    const onPointer = (e: PointerEvent) => {
      if (!fine) return;
      px = e.clientX / window.innerWidth - 0.5;
      py = e.clientY / window.innerHeight - 0.5;
      schedule();
    };

    const onScroll = () => {
      scroll = Math.min(window.scrollY, 900);
      schedule();
    };

    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    return () => {
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [motion, fine]);

  return (
    <section className="relative overflow-hidden">
      {/* Decorative depth field */}
      <div
        ref={layerRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 hidden select-none sm:block"
        style={{ perspective: "1200px" }}
      >
        {SHAPES.map((s, i) => (
          <div
            key={i}
            data-depth={s.depth}
            className={`absolute ${s.className}`}
            style={{ transform: "var(--parallax, none)", transition: "transform 400ms ease-out" }}
          >
            <div className={`spl-drift size-full rounded-[inherit] blur-[2px] ${s.tone}`} style={s.style} />
          </div>
        ))}
      </div>


      <div className="relative mx-auto grid w-full max-w-6xl gap-14 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[minmax(0,1.15fr)_auto] lg:items-center">
        <div className="min-w-0">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              <span className="inline-block size-1.5 rounded-full bg-emerald" aria-hidden="true" />
              Built for Nigerian private schools
            </span>
          </Reveal>

          <Reveal delay={80}>
            <h1 className="mt-6 font-display text-4xl leading-[1.06] font-semibold tracking-tight text-balance text-foreground sm:text-6xl">
              School fees, collected with institutional certainty.
            </h1>
          </Reveal>

          <Reveal delay={160}>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
              SchoolPay Lite gives your school one verified place to collect fees, track
              attendance, publish results and answer every parent's question — without a
              single notebook or WhatsApp receipt.
            </p>
          </Reveal>

          <Reveal delay={240}>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                to="/register-school"
                className="inline-flex items-center justify-center rounded-xl bg-primary px-6 py-3 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:-translate-y-0.5 hover:shadow-lifted"
              >
                Register your school
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex items-center justify-center rounded-xl border border-border bg-card px-6 py-3 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
              >
                See how it works
              </a>
            </div>
          </Reveal>

          <Reveal delay={320}>
            <p className="mt-6 text-sm text-muted-foreground">
              Free forever for schools under 50 pupils · 14-day free trial on paid plans
            </p>
          </Reveal>
        </div>

        <Reveal delay={200} className="justify-self-center lg:justify-self-end">
          <div style={{ perspective: "900px" }}>
            <div className="spl-spin-y">
              <VerifiedBadge size={220} className="h-auto w-40 sm:w-56 lg:w-64" title="SchoolPay Lite verified school mark" />
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export default Hero;
