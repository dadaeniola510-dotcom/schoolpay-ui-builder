import { cn } from "@/lib/utils";

type Tone = "gold" | "slate" | "emerald" | "navy";

const toneFill: Record<Tone, string> = {
  gold: "var(--gold)",
  slate: "var(--slate)",
  emerald: "var(--emerald)",
  navy: "var(--navy)",
};

const toneCheck: Record<Tone, string> = {
  gold: "var(--navy)",
  slate: "var(--parchment)",
  emerald: "var(--parchment)",
  navy: "var(--gold)",
};

/**
 * SchoolPay Lite signature mark: a scalloped 12-petal seal — a ring of
 * overlapping circles behind a solid center, with a checkmark.
 * Used as the logo icon, the standalone verified badge, and the app icon.
 */
export function VerifiedBadge({
  size = 24,
  tone = "gold",
  className,
}: {
  size?: number;
  tone?: Tone;
  className?: string;
}) {
  const petals = Array.from({ length: 12 }, (_, i) => i);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label="Verified school seal"
      className={cn("shrink-0", className)}
    >
      <g fill={toneFill[tone]}>
        {petals.map((i) => {
          const angle = (i * 360) / 12;
          const rad = (angle * Math.PI) / 180;
          const cx = +(24 + Math.cos(rad) * 13).toFixed(3);
          const cy = +(24 + Math.sin(rad) * 13).toFixed(3);
          return <circle key={i} cx={cx} cy={cy} r={7.6} />;
        })}
        <circle cx="24" cy="24" r="16" />
      </g>
      <path
        d="M16.4 24.6l5.1 5.1 10.1-10.6"
        fill="none"
        stroke={toneCheck[tone]}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandLock({
  subtitle,
  className,
}: {
  subtitle?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <VerifiedBadge size={30} tone="gold" />
      <div className="leading-tight">
        <div className="font-display text-[15px] font-semibold tracking-tight">
          SchoolPay <span className="text-gold">Lite</span>
        </div>
        {subtitle ? (
          <div className="text-[11px] uppercase tracking-[0.16em] opacity-65">{subtitle}</div>
        ) : null}
      </div>
    </div>
  );
}
