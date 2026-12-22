import { feeBreakdown, formatNaira } from "@/lib/pricing";

/** Plain-language list of what the annual management fee pays for. */
export function FeeBreakdown({ tier, premiumAction }: { tier: string; premiumAction?: React.ReactNode }) {
  const b = feeBreakdown(tier);
  return (
    <div>
      <ul className="divide-y divide-border/70 text-sm">
        {b.lines.map((l) => (
          <li key={l.key} className="flex items-start justify-between gap-4 py-3">
            <div>
              <p className="font-medium text-foreground">{l.label}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{l.detail}</p>
            </div>
            <span className="numeric shrink-0 font-medium">{formatNaira(l.amount)}</span>
          </li>
        ))}
        <li className="flex items-center justify-between gap-4 py-3 font-semibold">
          <span>Annual management fee ({tier})</span>
          <span className="numeric">{formatNaira(b.total)}</span>
        </li>
      </ul>
      <div className="mt-4 rounded-xl border border-hairline bg-muted/40 p-4 text-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-medium">Optional: Premium AI</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Faster, higher-quality AI answers on paid models, with the option to use Google Gemini. Skip it and the
              assistant keeps working on the free models.
            </p>
          </div>
          <span className="numeric shrink-0 font-medium">+ {formatNaira(b.aiPremium)}/yr</span>
        </div>
        {premiumAction ? <div className="mt-3">{premiumAction}</div> : null}
      </div>
    </div>
  );
}
