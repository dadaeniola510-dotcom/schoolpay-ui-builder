import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, LayoutTemplate } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useHomepageTemplate } from "@/lib/supabase-data";

export const Route = createFileRoute("/admin/homepage-template")({
  component: AdminHomepageTemplate,
  head: () => ({
    meta: [
      { title: "Homepage Template — SchoolPay Lite Admin" },
      {
        name: "description",
        content: "Configure the single homepage structure used for every school's public site.",
      },
      { property: "og:title", content: "Homepage Template — SchoolPay Lite Admin" },
      {
        property: "og:description",
        content: "Configure the single homepage structure used for every school's public site.",
      },
    ],
  }),
});

const defaultTone = "Warm & institutional";
const defaultHeadline = "Welcome to {{school_name}}";
const defaultAccentSource = "School's brand color";

const sectionDefs = [
  { id: "hero", label: "Hero" },
  { id: "about", label: "About the school" },
  { id: "admissions", label: "Admissions" },
  { id: "fees", label: "Fees summary" },
  { id: "gallery", label: "Gallery" },
  { id: "staff", label: "Staff" },
  { id: "news", label: "News & Events" },
  { id: "contact", label: "Contact" },
  { id: "footer", label: "Footer" },
].map((s) => ({ ...s, enabled: s.id !== "fees" }));

type Section = (typeof sectionDefs)[number];

function AdminHomepageTemplate() {
  const { data: template } = useHomepageTemplate();

  const [sections, setSections] = useState<Section[]>(sectionDefs);
  const [headline, setHeadline] = useState(template?.headline ?? defaultHeadline);
  const [tone, setTone] = useState(defaultTone);
  const [accentSource, setAccentSource] = useState(defaultAccentSource);
  const [showFees, setShowFees] = useState(false);

  function toggleSection(id: string) {
    setSections((prev) => prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)));
  }
  function move(id: string, dir: -1 | 1) {
    setSections((prev) => {
      const idx = prev.findIndex((s) => s.id === id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      return prev.map((section, i) => {
        if (i === idx) return prev[target] as Section;
        if (i === target) return prev[idx] as Section;
        return section;
      });
    });
  }

  function save() {
    toast.success("Homepage template saved. Applies to all future school sites.");
  }
  function reset() {
    setSections(sectionDefs);
    setHeadline(defaultHeadline);
    setTone(defaultTone);
    setAccentSource(defaultAccentSource);
    setShowFees(false);
    toast("Template reset to defaults.");
  }

  return (
    <div>
      <PageHeader
        title="Homepage Template"
        description="The one structure used to generate every school's public homepage."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={reset}>
              Reset
            </Button>
            <Button onClick={save}>Save changes</Button>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <div className="space-y-4">
          <SectionCard title="Sections & order" description="Toggle sections on or off, and reorder them.">
            <ul className="space-y-2">
              {sections.map((s, i) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-hairline px-3 py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <span className="numeric w-5 text-xs text-muted-foreground">{i + 1}</span>
                    <span className={s.enabled ? "text-sm" : "text-sm text-muted-foreground line-through"}>
                      {s.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="icon" variant="ghost" className="size-7" onClick={() => move(s.id, -1)}>
                      <ArrowUp className="size-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="size-7" onClick={() => move(s.id, 1)}>
                      <ArrowDown className="size-3.5" />
                    </Button>
                    <Switch checked={s.enabled} onCheckedChange={() => toggleSection(s.id)} />
                  </div>
                </li>
              ))}
            </ul>
          </SectionCard>

          <SectionCard title="Field settings">
            <div className="space-y-4">
              <div>
                <Label className="text-xs text-muted-foreground">Headline pattern</Label>
                <input
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Tone</Label>
                <Select value={tone} onValueChange={setTone}>
                  <SelectTrigger className="mt-1.5">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Warm & institutional">Warm & institutional</SelectItem>
                    <SelectItem value="Formal & academic">Formal & academic</SelectItem>
                    <SelectItem value="Friendly & modern">Friendly & modern</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Accent colour source</Label>
                <Select value={accentSource} onValueChange={setAccentSource}>
                  <SelectTrigger className="mt-1.5">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="School's brand color">School's brand color</SelectItem>
                    <SelectItem value="SchoolPay gold (default)">SchoolPay gold (default)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-hairline px-3 py-2.5">
                <div>
                  <p className="text-sm">Show fee amounts publicly</p>
                  <p className="text-xs text-muted-foreground">Displays fee ranges on the fees summary section.</p>
                </div>
                <Switch checked={showFees} onCheckedChange={setShowFees} />
              </div>
            </div>
          </SectionCard>
        </div>

        <SectionCard title="Live structure preview" description="How the enabled sections will stack on a school's site.">
          <div className="space-y-2">
            {sections
              .filter((s) => s.enabled)
              .map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-lg border border-dashed border-hairline bg-secondary/40 px-4 py-3"
                >
                  <span className="text-sm font-medium">{s.label}</span>
                  {s.id === "fees" ? (
                    <span className="text-xs text-muted-foreground">
                      {showFees ? "Amounts visible" : "Amounts hidden"}
                    </span>
                  ) : null}
                </div>
              ))}
            {sections.every((s) => !s.enabled) ? (
              <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-hairline py-10 text-center">
                <LayoutTemplate className="size-5 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">No sections enabled — the homepage would be blank.</p>
              </div>
            ) : null}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
