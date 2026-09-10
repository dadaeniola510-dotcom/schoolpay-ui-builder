type Props = {
  size?: number;
  className?: string;
  tone?: "gold" | "navy";
};

/**
 * SchoolPay Lite signature mark: a scalloped 12-petal seal
 * (ring of overlapping circles behind a solid core) with a checkmark.
 */
export function VerifiedBadge({ size = 28, className, tone = "gold" }: Props) {
  const petals = Array.from({ length: 12 }, (_, i) => i);
  const fill = tone === "gold" ? "var(--brass-gold)" : "var(--ink-navy)";
  const check = tone === "gold" ? "var(--ink-navy)" : "var(--brass-gold)";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label="SchoolPay verified seal"
      className={className}
    >
      <g>
        {petals.map((i) => {
          const angle = (i * 360) / 12;
          const rad = (angle * Math.PI) / 180;
          const cx = (50 + Math.cos(rad) * 32).toFixed(3);
          const cy = (50 + Math.sin(rad) * 32).toFixed(3);
          return <circle key={i} cx={cx} cy={cy} r={14} fill={fill} />;
        })}
        <circle cx="50" cy="50" r="32" fill={fill} />
        <path
          d="M35 51.5 L45.5 62 L66 41"
          fill="none"
          stroke={check}
          strokeWidth="8.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
