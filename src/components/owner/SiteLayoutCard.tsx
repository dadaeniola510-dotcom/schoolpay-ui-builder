import { useEffect, useState } from "react";
import { Building2, Check, Landmark, Loader2, School } from "lucide-react";
import { toast } from "sonner";

import { SectionCard } from "@/components/dashboard/primitives";
import { cn } from "@/lib/utils";
import { getSiteLayoutServer, setSiteLayoutServer, type SiteLayout } from "@/lib/sections.server";

const OPTIONS: { id: SiteLayout; icon: typeof School; title: string; text: string; combinedOnly?: boolean }[] = [
  { id: "single", icon: School, title: "One site", text: "All pupils and staff are in one compound. Simple and the best choice for most schools." },
  {
    id: "sections",
    icon: Landmark,
    title: "One site, Primary and Secondary sections",
    text: "Same compound, but the Primary school has its own Head Teacher who sees only primary pupils, classes and staff.",
    combinedOnly: true,
  },
  { id: "campuses", icon: Building2, title: "Several campuses", text: "Branches in different places, for example Ayobo and Lekki. Each campus has its own principal.", },
];

/** The owner decides how the school is organised. */
export function SiteLayoutCard() {
  const [state, setState] = useState<{ layout: SiteLayout; combined: boolean } | null>(null);
  const [busy, setBusy] = useState<SiteLayout | null>(null);

  useEffect(() => {
    void getSiteLayoutServer().then((r) => setState(r.ok ? { layout: r.layout, combined: r.combined } : null));
  }, []);
  if (!state) return null;

  async function choose(layout: SiteLayout) {
    if (layout === state!.layout) return;
    if (state!.layout === "sections" && !confirm("Switching away from sections removes the Head Teacher's access and merges the Primary section back into one site. Continue?")) return;
    setBusy(layout);
    const r = await setSiteLayoutServer({ data: { layout } });
    setBusy(null);
    if (!r.ok) return toast.error(r.error);
    toast.success("Saved. Reloading…");
    setTimeout(() => window.location.reload(), 700);
  }

  return (
    <SectionCard title="How is your school organised?" description="You decide. You can change this later.">
      <div className="grid gap-3">
        {OPTIONS.filter((o) => !o.combinedOnly || state.combined || state.layout === "sections").map((o) => {
          const active = state.layout === o.id;
          return (
            <button
              key={o.id}
              type="button"
              disabled={busy !== null}
              onClick={() => void choose(o.id)}
              className={cn(
                "flex items-start gap-3 rounded-xl border p-4 text-left transition",
                active ? "border-foreground bg-muted/50" : "border-border hover:border-foreground/40",
              )}
            >
              <o.icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{o.title}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{o.text}</span>
              </span>
              {busy === o.id ? <Loader2 className="size-4 animate-spin" /> : active ? <Check className="size-4" /> : null}
            </button>
          );
        })}
        {!state.combined ? (
          <p className="text-xs text-muted-foreground">Primary and Secondary sections appear when your school teaches both. You can set that under School type.</p>
        ) : null}
      </div>
    </SectionCard>
  );
}
