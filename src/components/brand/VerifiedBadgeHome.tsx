import { cn } from "@/lib/utils";

type VerifiedBadgeProps = {
  /** Rendered pixel size of the mark. */
  size?: number;
  /** Visual treatment: brass on parchment, emerald on light, or inverse on ink. */
  tone?: "brass" | "emerald" | "inverse";
  /** Optional short glyph rendered inside the scallop (e.g. "SP", a checkmark is default). */
  label?: string;
  className?: string;
  /** Accessible name; set to empty string to mark purely decorative. */
  title?: string;
};

/**
 * SchoolPay Lite verified mark.
 * A scalloped 12-petal seal with a brass hairline ring and a centred check.
 * Single source of truth — reuse this component everywhere a verification
 * seal is needed (school cards, receipts, dashboards, badges).
 */
export function VerifiedBadge({
  size = 40,
  tone = "brass",
  label,
  className,
  title = "Verified school",
}: VerifiedBadgeProps) {
  const petals = 12;
  const cx = 50;
  const cy = 50;
  const rOuter = 47;
  const rInner = 38.5;

  // Build the scalloped outline: 12 outward arcs between inner notch points.
  const pointAt = (angleDeg: number, r: number) => {
    const a = (angleDeg * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
  };

  const step = 360 / petals;
  let d = "";
  for (let i = 0; i < petals; i++) {
    const start = i * step - 90;
    const end = start + step;
    const [sx, sy] = pointAt(start, rInner);
    const [mx, my] = pointAt(start + step / 2, rOuter);
    const [ex, ey] = pointAt(end, rInner);
    if (i === 0) d += `M ${sx.toFixed(2)} ${sy.toFixed(2)} `;
    d += `Q ${mx.toFixed(2)} ${my.toFixed(2)} ${ex.toFixed(2)} ${ey.toFixed(2)} `;
  }
  d += "Z";

  const toneClass =
    tone === "inverse"
      ? "text-brass [--seal-fill:var(--color-ink)] [--seal-glyph:var(--color-parchment)]"
      : tone === "emerald"
        ? "text-emerald [--seal-fill:var(--color-emerald-soft)] [--seal-glyph:var(--color-emerald)]"
        : "text-brass [--seal-fill:var(--color-brass-soft)] [--seal-glyph:var(--color-ink)]";

  const decorative = title === "";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={cn("shrink-0", toneClass, className)}
      role={decorative ? "presentation" : "img"}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : title}
    >
      {!decorative && <title>{title}</title>}
      <path d={d} fill="var(--seal-fill)" stroke="currentColor" strokeWidth={2.5} strokeLinejoin="round" />
      <circle cx={cx} cy={cy} r={31} fill="none" stroke="currentColor" strokeWidth={1.25} opacity={0.8} />
      {label ? (
        <text
          x={cx}
          y={cy + 6.5}
          textAnchor="middle"
          fill="var(--seal-glyph)"
          style={{ font: "600 24px var(--font-mono)", letterSpacing: "0.04em" }}
        >
          {label}
        </text>
      ) : (
        <path
          d="M37 51.5 L46 60.5 L64 41.5"
          fill="none"
          stroke="var(--seal-glyph)"
          strokeWidth={7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

export default VerifiedBadge;
