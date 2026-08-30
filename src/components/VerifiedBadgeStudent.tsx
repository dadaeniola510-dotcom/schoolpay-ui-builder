type Props = {
  size?: number;
  className?: string;
  /** ring color */
  petal?: string;
  /** checkmark color */
  check?: string;
};

/**
 * Scalloped 12-petal verified badge: a ring of overlapping circles behind a
 * solid center disc, with a checkmark. Single mark used as logo + seal.
 */
export function VerifiedBadge({
  size = 28,
  className,
  petal = "var(--brass-gold)",
  check = "var(--ink-navy)",
}: Props) {
  const petals = Array.from({ length: 12 }, (_, i) => i * 30);

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="Verified"
    >
      <g fill={petal}>
        {petals.map((deg) => (
          <circle key={deg} cx="50" cy="18" r="15" transform={`rotate(${deg} 50 50)`} />
        ))}
        <circle cx="50" cy="50" r="34" />
      </g>
      <path
        d="M35 51.5 L45.5 62 L66 40"
        fill="none"
        stroke={check}
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
