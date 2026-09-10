import { cn } from "@/lib/utils";

/**
 * SchoolPay Lite signature mark: a scalloped 12-petal "verified badge" —
 * a ring of overlapping circles behind a solid center, with a checkmark.
 * Static by default; the 3D coin-spin is reserved for the public homepage.
 */
export function VerifiedBadge({
  className,
  size = 64,
  tone = "gold-on-navy",
  animateCheck = false,
}: {
  className?: string;
  size?: number;
  tone?: "gold-on-navy" | "navy-on-parchment" | "emerald";
  animateCheck?: boolean;
}) {
  const petal =
    tone === "emerald"
      ? "var(--deep-emerald)"
      : tone === "navy-on-parchment"
        ? "var(--ink-navy)"
        : "var(--brass-gold)";
  const check = tone === "gold-on-navy" ? "var(--ink-navy)" : "var(--parchment)";

  // Precomputed 12-petal ring (radius 26 around 50,50) — literal values keep
  // server and client markup byte-identical.
  const petals = [
    ["76", "50"], ["72.517", "63"], ["63", "72.517"], ["50", "76"],
    ["37", "72.517"], ["27.483", "63"], ["24", "50"], ["27.483", "37"],
    ["37", "27.483"], ["50", "24"], ["63", "27.483"], ["72.517", "37"],
  ] as const;


  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role="img"
      aria-label="SchoolPay Lite verified badge"
      className={cn("shrink-0", className)}
    >
      <g fill={petal}>
        {petals.map(([cx, cy]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={15} />
        ))}
        <circle cx="50" cy="50" r="34" />
      </g>
      <path
        d="M36 51.5 L46 61.5 L65 41"
        fill="none"
        stroke={check}
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={animateCheck ? "animate-check-draw" : undefined}
      />
    </svg>
  );
}
