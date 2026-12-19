import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";
import { SectionCard } from "@/components/dashboard/primitives";
import { getPrincipalTeachingServer, setPrincipalAlsoTeachesServer } from "@/lib/leadership.server";

/** Lets a principal take a class and subjects like any teacher. */
export function IAlsoTeach() {
  const [on, setOn] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void getPrincipalTeachingServer().then((r) => setOn(r.ok ? r.enabled : null));
  }, []);
  if (on === null) return null;

  async function toggle(v: boolean) {
    setSaving(true);
    const r = await setPrincipalAlsoTeachesServer({ data: { enabled: v } });
    setSaving(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(v ? "You are now on the teachers list. Assign yourself a class and subjects under Teachers." : "Teaching switched off.");
    window.location.reload();
  }

  return (
    <SectionCard title="I also teach" description="Take a class and subjects yourself, with the same login.">
      <div className="flex items-start justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          Switch this on and you appear in the Teachers list. Assign yourself a class and subjects there, then use
          "Switch to Teacher view" in the menu to mark attendance, enter scores and set exams. You approve your own exams.
        </p>
        <Switch checked={on} disabled={saving} onCheckedChange={(v) => void toggle(v)} aria-label="I also teach" />
      </div>
    </SectionCard>
  );
}
