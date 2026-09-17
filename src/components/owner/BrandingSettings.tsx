/**
 * Branding settings editor — shared by the owner and principal branding pages.
 *
 * Loads the school's current branding, lets an authorised owner/principal edit
 * logo, favicon, colours, motto, and the plan-gated "Powered by" toggle, with a
 * live preview that uses the SAME design tokens as the real dashboards.
 *
 * Saves via saveSchoolBrandingServer (requireSchoolAdmin — own school only).
 * Logo/favicon uploads reuse uploadSchoolHomepageImageServer (same guard).
 */
import { useEffect, useState, type CSSProperties } from "react";
import { GraduationCap, Loader2, Upload, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/lib/auth-context";
import { useSchoolBranding } from "@/lib/branding-hooks";
import {
  planAllowsWhiteLabel,
  DEFAULT_PRIMARY,
  DEFAULT_SECONDARY,
  DEFAULT_ACCENT,
  DEFAULT_BACKGROUND,
  DEFAULT_TEXT,
  contrastOn,
  lighten,
} from "@/lib/branding";
import {
  saveSchoolBrandingServer,
  type SaveBrandingInput,
} from "@/lib/branding.server";
import { uploadSchoolHomepageImageServer } from "@/lib/homepage.server";

const HEX = /^#[0-9a-fA-F]{6}$/;

function ColorInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <Label className="text-sm">{label}</Label>
      <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-input bg-background px-2.5 py-2">
        <input
          type="color"
          value={HEX.test(value) ? value : "#000000"}
          onChange={(e) => onChange(e.target.value)}
          className="size-7 shrink-0 cursor-pointer rounded border border-border bg-transparent p-0"
          aria-label={label}
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full bg-transparent text-sm outline-none"
          placeholder="#12213b"
        />
      </div>
    </div>
  );
}

function ImageUpload({
  label,
  currentUrl,
  onUploaded,
  schoolId,
}: {
  label: string;
  currentUrl: string | null;
  onUploaded: (url: string | null) => void;
  schoolId: string;
}) {
  const [busy, setBusy] = useState(false);

  async function handle(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be 5 MB or smaller.");
      return;
    }
    setBusy(true);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = (reader.result as string).split(",")[1] ?? "";
        const res = await uploadSchoolHomepageImageServer({
          data: {
            schoolId,
            fileBase64: base64,
            filename: file.name,
            contentType: file.type,
          },
        });
        setBusy(false);
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        onUploaded(res.url);
        toast.success(`${label} updated.`);
      };
      reader.readAsDataURL(file);
    } catch {
      setBusy(false);
      toast.error("Could not read the file.");
    }
  }

  return (
    <div>
      <Label className="text-sm">{label}</Label>
      <div className="mt-1.5 flex items-center gap-3">
        <div className="grid size-12 place-items-center overflow-hidden rounded-lg border border-input bg-background">
          {currentUrl ? (
            <img src={currentUrl} alt={label} className="size-full object-contain" />
          ) : (
            <GraduationCap className="size-5 text-muted-foreground" />
          )}
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-input bg-background px-3 py-2 text-sm hover:bg-accent/10">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
          Upload
          <input type="file" accept="image/*" onChange={handle} className="hidden" />
        </label>
        {currentUrl ? (
          <Button variant="ghost" size="sm" onClick={() => onUploaded(null)}>
            Remove
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Mini live preview using the form's current values (same tokens as real UI). */
function BrandPreview({ form }: { form: SaveBrandingInput }) {
  const primary = HEX.test(form.primaryColor) ? form.primaryColor : DEFAULT_PRIMARY;
  const accent = HEX.test(form.accentColor) ? form.accentColor : DEFAULT_ACCENT;
  const bg = HEX.test(form.backgroundColor) ? form.backgroundColor : DEFAULT_BACKGROUND;
  const text = HEX.test(form.textColor) ? form.textColor : DEFAULT_TEXT;
  const onPrimary = contrastOn(primary);

  const vars: CSSProperties = {
    "--ink-navy": primary,
    "--brass-gold": accent,
    "--parchment": bg,
    "--background": bg,
    "--foreground": text,
    "--sidebar": primary,
    "--sidebar-foreground": onPrimary,
  } as CSSProperties;

  return (
    <div style={vars} className="overflow-hidden rounded-2xl border border-border">
      <div className="flex">
        <div className="flex w-40 flex-col gap-2 bg-[var(--sidebar)] p-3 text-[var(--sidebar-foreground)]">
          <div className="flex items-center gap-2">
            {form.logoUrl ? (
              <img src={form.logoUrl} alt="logo" className="size-6 rounded object-contain" />
            ) : (
              <span className="grid size-6 place-items-center rounded" style={{ background: accent, color: primary }}>
                <GraduationCap className="size-3.5" />
              </span>
            )}
            <span className="truncate text-xs font-semibold">{form.displayName || "School Name"}</span>
          </div>
          {["Dashboard", "Pupils", "Fees", "Reports"].map((l, i) => (
            <div
              key={l}
              className={`rounded px-2 py-1.5 text-[11px] ${
                i === 0 ? "font-medium" : "opacity-70"
              }`}
              style={i === 0 ? { background: lighten(primary, 0.12) } : undefined}
            >
              {l}
            </div>
          ))}
          {form.brandingEnabled && form.showPoweredBy ? (
            <div className="mt-auto pt-2 text-center text-[8px] opacity-50">Powered by SchoolPay Lite</div>
          ) : null}
        </div>
        <div className="flex-1 bg-[var(--background)] p-4 text-[var(--foreground)]">
          <p className="font-display text-sm font-semibold">{form.displayName || "School Name"}</p>
          {form.motto ? <p className="mt-0.5 text-[10px] opacity-70">{form.motto}</p> : null}
          <div className="mt-3 rounded-lg border border-border bg-card p-3 shadow-sm">
            <p className="text-[11px] font-medium">Welcome</p>
            <p className="mt-1 text-[10px] opacity-70">Your branded dashboard preview.</p>
            <button
              className="mt-2 rounded px-2 py-1 text-[10px] font-medium"
              style={{ background: primary, color: onPrimary }}
            >
              Primary button
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function BrandingSettings() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { branding, loading } = useSchoolBranding();
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<SaveBrandingInput>({
    displayName: "",
    primaryColor: DEFAULT_PRIMARY,
    secondaryColor: DEFAULT_SECONDARY,
    accentColor: DEFAULT_ACCENT,
    backgroundColor: DEFAULT_BACKGROUND,
    textColor: DEFAULT_TEXT,
    motto: "",
    logoUrl: null,
    faviconUrl: null,
    brandingEnabled: true,
    showPoweredBy: true,
  });

  // Hydrate from saved branding.
  useEffect(() => {
    if (!branding) return;
    setForm({
      displayName: branding.displayName,
      primaryColor: branding.primaryColor,
      secondaryColor: branding.secondaryColor,
      accentColor: branding.accentColor,
      backgroundColor: branding.backgroundColor,
      textColor: branding.textColor,
      motto: branding.motto,
      logoUrl: branding.logoUrl,
      faviconUrl: branding.faviconUrl,
      brandingEnabled: branding.brandingEnabled,
      showPoweredBy: branding.showPoweredBy,
    });
  }, [branding]);

  const set = <K extends keyof SaveBrandingInput>(k: K) => (v: SaveBrandingInput[K]) =>
    setForm((p) => ({ ...p, [k]: v }));

  const canWhiteLabel = planAllowsWhiteLabel(branding?.plan);

  async function save() {
    if (!schoolId) return;
    if (!form.displayName.trim()) {
      toast.error("School name is required.");
      return;
    }
    setSaving(true);
    const res = await saveSchoolBrandingServer({ data: form });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Branding saved.");
    // Force a reload of the cached branding so dashboards update.
    window.location.reload();
  }

  function resetDefaults() {
    setForm((p) => ({
      ...p,
      primaryColor: DEFAULT_PRIMARY,
      secondaryColor: DEFAULT_SECONDARY,
      accentColor: DEFAULT_ACCENT,
      backgroundColor: DEFAULT_BACKGROUND,
      textColor: DEFAULT_TEXT,
      motto: "",
      brandingEnabled: true,
      showPoweredBy: true,
    }));
    toast.info("Reset to platform defaults. Save to apply.");
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      {/* Editor */}
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-xl font-semibold">School branding</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Make the portal feel like your school's own platform. Changes apply across every
            dashboard for your staff, teachers, parents and students.
          </p>
        </div>

        <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
          <div>
            <Label htmlFor="displayName" className="text-sm">School display name</Label>
            <Input
              id="displayName"
              value={form.displayName}
              onChange={(e) => set("displayName")(e.target.value)}
              className="mt-1.5"
              maxLength={80}
            />
          </div>

          <ImageUpload
            label="School logo"
            currentUrl={form.logoUrl}
            onUploaded={(url) => set("logoUrl")(url)}
            schoolId={schoolId ?? ""}
          />
          <ImageUpload
            label="Favicon (optional)"
            currentUrl={form.faviconUrl}
            onUploaded={(url) => set("faviconUrl")(url)}
            schoolId={schoolId ?? ""}
          />

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <ColorInput label="Primary" value={form.primaryColor} onChange={set("primaryColor")} />
            <ColorInput label="Accent" value={form.accentColor} onChange={set("accentColor")} />
            <ColorInput label="Secondary" value={form.secondaryColor} onChange={set("secondaryColor")} />
            <ColorInput label="Background" value={form.backgroundColor} onChange={set("backgroundColor")} />
            <ColorInput label="Text" value={form.textColor} onChange={set("textColor")} />
          </div>

          <div>
            <Label htmlFor="motto" className="text-sm">School motto (optional)</Label>
            <Input
              id="motto"
              value={form.motto}
              onChange={(e) => set("motto")(e.target.value)}
              className="mt-1.5"
              maxLength={140}
              placeholder="Knowledge · Integrity · Excellence"
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
            <div>
              <p className="text-sm font-medium">Enable branding</p>
              <p className="text-xs text-muted-foreground">Turn off to use the default SchoolPay Lite theme.</p>
            </div>
            <Switch checked={form.brandingEnabled} onCheckedChange={set("brandingEnabled")} />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
            <div>
              <p className="text-sm font-medium">Show "Powered by SchoolPay Lite"</p>
              <p className="text-xs text-muted-foreground">
                {canWhiteLabel
                  ? "Your plan lets you hide the watermark (white-label)."
                  : "Available on Medium, Large and Custom plans."}
              </p>
            </div>
            <Switch
              checked={form.showPoweredBy}
              onCheckedChange={set("showPoweredBy")}
              disabled={!canWhiteLabel}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            Save branding
          </Button>
          <Button variant="outline" onClick={resetDefaults}>
            <RotateCcw className="mr-2 size-4" /> Reset to defaults
          </Button>
        </div>
      </div>

      {/* Live preview */}
      <div className="lg:sticky lg:top-8 lg:self-start">
        <h3 className="mb-3 font-display text-lg font-semibold">Live preview</h3>
        <BrandPreview form={form} />
        <p className="mt-3 text-xs text-muted-foreground">
          This preview uses the same design tokens as the real dashboards. Browser title and
          favicon update on the live portal after you save.
        </p>
      </div>
    </div>
  );
}
