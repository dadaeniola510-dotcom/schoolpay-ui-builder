import { useEffect, useState } from "react";
import { toast } from "sonner";

import { SectionCard, Pill } from "@/components/dashboard/primitives";
import { getAiSettingsServer, setAiChoiceServer, type AiSettings } from "@/lib/ai-settings.server";

/** Shows which AI the school is on and lets Premium schools pick Gemini. */
export function AiPlanCard() {
  const [s, setS] = useState<AiSettings | null>(null);
  useEffect(() => {
    void getAiSettingsServer().then((r) => setS(r.ok ? r : null));
  }, []);
  if (!s) return null;

  async function choose(choice: "auto" | "gemini") {
    const r = await setAiChoiceServer({ data: { choice } });
    if (!r.ok) return toast.error(r.error);
    setS({ ...s!, choice });
    toast.success("AI preference saved");
  }

  return (
    <SectionCard
      title="AI assistant"
      description="Used by pupils, teachers and the principal."
      actions={<Pill tone={s.plan === "premium" ? "emerald" : "slate"}>{s.plan === "premium" ? "Premium AI" : "Free models"}</Pill>}
    >
      {s.plan === "free" ? (
        <p className="text-sm text-muted-foreground">
          Your assistant runs on free AI models, included in your management fee. It can be slower at busy times. Premium AI uses
          faster paid models and lets you choose Google Gemini. See the price under Licence &amp; Payment, then contact us to switch it on.
        </p>
      ) : (
        <div className="space-y-2 text-sm">
          <p className="text-muted-foreground">Premium AI is on{s.premiumUntil ? ` until ${new Date(s.premiumUntil).toLocaleDateString("en-NG")}` : ""}. Choose the model family:</p>
          {(["auto", "gemini"] as const).map((c) => (
            <label key={c} className="flex cursor-pointer items-center gap-2">
              <input type="radio" name="ai-choice" checked={s.choice === c} onChange={() => void choose(c)} />
              <span>{c === "auto" ? "Recommended (best available paid model)" : "Google Gemini"}</span>
            </label>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
