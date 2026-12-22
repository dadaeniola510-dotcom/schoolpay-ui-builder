import { useEffect, useState } from "react";
import { toast } from "sonner";

import { SectionCard, Pill } from "@/components/dashboard/primitives";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { AI_PREMIUM_YEARLY } from "@/lib/pricing";
import { initializeAiPremiumPayment, verifyPaystackPayment } from "@/lib/paystack.server";
import { getAiSettingsServer, setAiChoiceServer, type AiSettings } from "@/lib/ai-settings.server";

/** Shows which AI the school is on and lets Premium schools pick Gemini. */
export function AiPlanCard() {
  const [s, setS] = useState<AiSettings | null>(null);
  const [paying, setPaying] = useState(false);
  const { session } = useAuth();
  const load = () => void getAiSettingsServer().then((r) => setS(r.ok ? r : null));
  useEffect(() => {
    // Back from Paystack: confirm the payment, then show the new plan.
    const ref = new URLSearchParams(window.location.search).get("reference");
    if (ref && window.location.search.includes("ai=paid")) {
      void verifyPaystackPayment({ data: ref }).then((v) => {
        if (v.ok && v.status === "success") toast.success("Premium AI is now on 🎉");
        else toast.error("We could not confirm that payment yet. It will switch on automatically once Paystack confirms it.");
        window.history.replaceState({}, "", window.location.pathname);
        load();
      });
    } else load();
  }, []);

  async function buy() {
    setPaying(true);
    const r = await initializeAiPremiumPayment({ data: { email: session?.email ?? "" } });
    if (!r.ok) { setPaying(false); toast.error(r.error); return; }
    window.location.href = r.authorizationUrl;
  }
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
        <>
        <p className="text-sm text-muted-foreground">
          Your assistant runs on free AI models, included in your management fee. It can be slower at busy times. Premium AI uses
          faster paid models and lets you choose Google Gemini.
        </p>
        <Button className="mt-3" onClick={buy} disabled={paying}>
          {paying ? <Loader2 className="size-4 animate-spin" /> : null}
          Get Premium AI — ₦{AI_PREMIUM_YEARLY.toLocaleString("en-NG")} / year
        </Button>
        </>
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
