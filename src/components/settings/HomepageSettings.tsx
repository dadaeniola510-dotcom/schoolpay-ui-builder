/**
 * Principal dashboard — per-school homepage settings.
 *
 * Everything here feeds the public homepage at /s/[school-slug]:
 * display name, tagline, primary colour, contact details, stats, and the
 * school's own photos (logo, hero, campus life) uploaded to the
 * `school-homepage-media` Supabase storage bucket. Photos upload immediately
 * on selection (with preview); Save persists all values.
 */
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Copy, ExternalLink, ImagePlus, Loader2, Trash2, Upload } from "lucide-react";

import { SectionCard } from "@/components/dashboard/primitives";
import { getSchoolPublicUrl } from "@/lib/url";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth-context";
import { useSchool, useSchoolHomepageSettings } from "@/lib/supabase-data";
import {
  saveSchoolHomepageSettingsServer,
  uploadSchoolHomepageImageServer,
} from "@/lib/homepage.server";
import {
  IMAGE_TYPES,
  MAX_CAMPUS_PHOTOS,
  MAX_IMAGE_BYTES,
  DEFAULT_PRIMARY_COLOR,
  type SchoolHomepageSettingsRow,
} from "@/lib/school-homepage";

type Form = {
  displayName: string;
  tagline: string;
  primaryColor: string;
  address: string;
  phone: string;
  logoUrl: string | null;
  heroImageUrl: string | null;
  campusPhotos: string[];
  statYears: string;
  statStudents: string;
  statRatio: string;
  email: string;
  workingHours: string;
  about: string;
  vision: string;
  mission: string;
  coreValues: string;
  curriculum: string;
};

const emptyForm: Form = {
  displayName: "",
  tagline: "",
  primaryColor: DEFAULT_PRIMARY_COLOR,
  address: "",
  phone: "",
  logoUrl: null,
  heroImageUrl: null,
  campusPhotos: [],
  statYears: "",
  statStudents: "",
  statRatio: "",
  email: "",
  workingHours: "",
  about: "",
  vision: "",
  mission: "",
  coreValues: "",
  curriculum: "",
};

function formFromSettings(
  schoolName: string,
  settings: SchoolHomepageSettingsRow | null,
): Form {
  return {
    displayName: settings?.display_name ?? schoolName ?? "",
    tagline: settings?.tagline ?? "",
    primaryColor: settings?.primary_color ?? DEFAULT_PRIMARY_COLOR,
    address: settings?.address ?? "",
    phone: settings?.phone ?? "",
    logoUrl: settings?.logo_url ?? null,
    heroImageUrl: settings?.hero_image_url ?? null,
    campusPhotos: Array.isArray(settings?.campus_photos) ? settings.campus_photos : [],
    statYears: settings?.stat_years ?? "",
    statStudents: settings?.stat_students ?? "",
    statRatio: settings?.stat_ratio ?? "",
    email: settings?.email ?? "",
    workingHours: settings?.working_hours ?? "",
    about: settings?.about ?? "",
    vision: settings?.vision ?? "",
    mission: settings?.mission ?? "",
    coreValues: settings?.core_values ?? "",
    curriculum: settings?.curriculum ?? "",
  };
}

async function fileToBase64(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  let binary = "";
  const bytes = new Uint8Array(buf);
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function HomepageSettings() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: school } = useSchool(schoolId);
  const { data: settings, loading: loadingSettings } = useSchoolHomepageSettings(schoolId);

  const [form, setForm] = useState<Form>(emptyForm);
  const [loaded, setLoaded] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null); // "logo" | "hero" | "campus"
  const [saving, setSaving] = useState(false);

  const logoInput = useRef<HTMLInputElement>(null);
  const heroInput = useRef<HTMLInputElement>(null);
  const campusInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!loaded && !loadingSettings && school) {
      setForm(formFromSettings(school.name, settings));
      setLoaded(true);
    }
  }, [loaded, loadingSettings, school, settings]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  /* ---------------------------------------------------------------- */
  /* Uploads                                                          */
  /* ---------------------------------------------------------------- */

  async function handleUpload(file: File, purpose: "logo" | "hero" | "campus") {
    if (!schoolId) return void toast.error("Your account isn't linked to a school.");
    if (!IMAGE_TYPES.includes(file.type))
      return void toast.error("Only PNG, JPEG, WebP or GIF images are allowed.");
    if (file.size > MAX_IMAGE_BYTES)
      return void toast.error("Image must be 5 MB or smaller.");
    if (purpose === "campus" && form.campusPhotos.length >= MAX_CAMPUS_PHOTOS)
      return void toast.error(`You can upload at most ${MAX_CAMPUS_PHOTOS} campus photos.`);

    setUploading(purpose);
    try {
      const fileBase64 = await fileToBase64(file);
      const res = await uploadSchoolHomepageImageServer({
        data: { schoolId, fileBase64, filename: file.name, contentType: file.type },
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (purpose === "logo") set("logoUrl", res.url);
      else if (purpose === "hero") set("heroImageUrl", res.url);
      else set("campusPhotos", [...form.campusPhotos, res.url]);
      toast.success("Photo uploaded. Remember to save your changes.");
    } catch {
      toast.error("Upload failed. Please try again.");
    } finally {
      setUploading(null);
    }
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>, purpose: "logo" | "hero" | "campus") {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-picking the same file
    if (file) void handleUpload(file, purpose);
  }

  /* ---------------------------------------------------------------- */
  /* Save                                                             */
  /* ---------------------------------------------------------------- */

  async function save() {
    if (!schoolId) return void toast.error("Your account isn't linked to a school.");
    if (!form.displayName.trim()) return void toast.error("Display name is required.");
    if (!/^#[0-9a-fA-F]{6}$/.test(form.primaryColor.trim()))
      return void toast.error("Primary colour must be a hex value like #6366f1.");

    setSaving(true);
    try {
      const res = await saveSchoolHomepageSettingsServer({
        data: {
          schoolId,
          displayName: form.displayName,
          tagline: form.tagline,
          primaryColor: form.primaryColor,
          address: form.address,
          phone: form.phone,
          logoUrl: form.logoUrl,
          heroImageUrl: form.heroImageUrl,
          campusPhotos: form.campusPhotos,
          statYears: form.statYears,
          statStudents: form.statStudents,
          statRatio: form.statRatio,
          email: form.email,
          workingHours: form.workingHours,
          about: form.about,
          vision: form.vision,
          mission: form.mission,
          coreValues: form.coreValues,
          curriculum: form.curriculum,
        },
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Homepage updated.");
    } catch {
      toast.error("Couldn't save your homepage settings.");
    } finally {
      setSaving(false);
    }
  }

  const liveUrl = school?.slug ? getSchoolPublicUrl(school.slug) : null;

  return (
    <div className="space-y-4">
    <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
      {/* ------------------------------ Branding ------------------------------ */}
      <div className="space-y-4">
        <SectionCard
          title="Branding"
          description="Your name, tagline and colour appear on every page of your website."
        >
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="hp-display-name">School display name</Label>
              <Input
                id="hp-display-name"
                value={form.displayName}
                onChange={(e) => set("displayName", e.target.value)}
                placeholder="e.g. King David Group of Schools"
                maxLength={80}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hp-tagline">Tagline</Label>
              <Input
                id="hp-tagline"
                value={form.tagline}
                onChange={(e) => set("tagline", e.target.value)}
                placeholder="e.g. Excellence is a language"
                maxLength={120}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Primary colour</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Pick primary colour"
                  value={/^#[0-9a-fA-F]{6}$/.test(form.primaryColor) ? form.primaryColor : DEFAULT_PRIMARY_COLOR}
                  onChange={(e) => set("primaryColor", e.target.value)}
                  className="size-10 cursor-pointer rounded-lg border border-input bg-background p-1"
                />
                <Input
                  value={form.primaryColor}
                  onChange={(e) => set("primaryColor", e.target.value)}
                  placeholder="#6366f1"
                  className="w-36 font-mono"
                  maxLength={7}
                />
                <span
                  className="ml-1 inline-block size-9 rounded-lg border border-border"
                  style={{ background: form.primaryColor || DEFAULT_PRIMARY_COLOR }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Used for buttons, cards, the menu and the footer on every page.
              </p>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Contact details" description="Shown on the Contact page, the top bar and the footer.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="hp-address">Address</Label>
              <Input
                id="hp-address"
                value={form.address}
                onChange={(e) => set("address", e.target.value)}
                placeholder="12 Unity Road, Ikeja, Lagos"
                maxLength={200}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hp-phone">Phone</Label>
              <Input
                id="hp-phone"
                value={form.phone}
                onChange={(e) => set("phone", e.target.value)}
                placeholder="+234 800 000 0000"
                maxLength={40}
              />
            </div>
          </div>
        </SectionCard>

        <SectionCard title="About your school" description="Shown on your About page and homepage. Leave blank to use friendly defaults.">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="hp-about">About us</Label>
              <Textarea id="hp-about" rows={4} value={form.about} onChange={(e) => set("about", e.target.value)} maxLength={1200} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="hp-vision">Vision statement</Label>
                <Textarea id="hp-vision" rows={3} value={form.vision} onChange={(e) => set("vision", e.target.value)} maxLength={500} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hp-mission">Mission statement</Label>
                <Textarea id="hp-mission" rows={3} value={form.mission} onChange={(e) => set("mission", e.target.value)} maxLength={500} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hp-values">Core values (one per line)</Label>
                <Textarea id="hp-values" rows={4} value={form.coreValues} onChange={(e) => set("coreValues", e.target.value)} placeholder={"Godliness\nIntegrity\nExcellence"} maxLength={400} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hp-curriculum">Curriculum / exams (one per line)</Label>
                <Textarea id="hp-curriculum" rows={4} value={form.curriculum} onChange={(e) => set("curriculum", e.target.value)} placeholder={"BECE\nWASSCE\nNECO SSCE"} maxLength={600} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hp-email">Public email</Label>
                <Input id="hp-email" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="info@yourschool.com" maxLength={120} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hp-hours">Working hours</Label>
                <Input id="hp-hours" value={form.workingHours} onChange={(e) => set("workingHours", e.target.value)} placeholder="Mon – Fri: 8AM to 5PM" maxLength={120} />
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Numbers on the home page (optional)" description="Three numbers shown under the banner.">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="hp-stat-years">Years of excellence</Label>
              <Input id="hp-stat-years" value={form.statYears} onChange={(e) => set("statYears", e.target.value)} placeholder="25" maxLength={12} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hp-stat-students">Pupils enrolled</Label>
              <Input id="hp-stat-students" value={form.statStudents} onChange={(e) => set("statStudents", e.target.value)} placeholder="1,200+" maxLength={12} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hp-stat-ratio">Student : teacher ratio</Label>
              <Input id="hp-stat-ratio" value={form.statRatio} onChange={(e) => set("statRatio", e.target.value)} placeholder="15:1" maxLength={12} />
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Leave all three blank and the stats band is simply hidden. We never show made-up numbers.
          </p>
        </SectionCard>
      </div>

      {/* ------------------------------ Photos ------------------------------ */}
      <div className="space-y-4">
        {/* Live preview of the banner, updates as you type */}
        <div className="overflow-hidden rounded-2xl border border-border shadow-sm">
          <div className="flex items-center gap-2 bg-white px-3 py-2">
            {form.logoUrl ? <img src={form.logoUrl} alt="" className="size-7 rounded object-contain" /> : <span className="size-7 rounded" style={{ background: form.primaryColor }} />}
            <span className="truncate text-xs font-bold text-foreground">{form.displayName || "Your school name"}</span>
          </div>
          <div className="relative px-4 py-8 text-white" style={{ background: form.primaryColor || DEFAULT_PRIMARY_COLOR }}>
            {form.heroImageUrl ? <img src={form.heroImageUrl} alt="" className="absolute inset-0 size-full object-cover opacity-40" /> : null}
            <div className="relative">
              <p className="text-[10px] font-semibold uppercase tracking-widest opacity-80">Admissions open</p>
              <p className="mt-1 font-display text-xl font-bold leading-tight">{form.tagline || "Your tagline appears here"}</p>
            </div>
          </div>
          <p className="bg-card px-3 py-2 text-[11px] text-muted-foreground">Preview of your home page banner</p>
        </div>

        <SectionCard
          title="Your website"
          description="This is the address parents and pupils visit."
          actions={
            liveUrl ? (
              <Button variant="outline" size="sm" asChild>
                <a href={liveUrl} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-3.5" />
                  View live
                </a>
              </Button>
            ) : null
          }
        >
          {liveUrl ? (
            <div className="flex items-center gap-2">
              <p className="flex-1 truncate text-sm text-muted-foreground">
                Your website is at <span className="font-medium text-foreground">{liveUrl}</span>
              </p>
              <Button
                variant="outline"
                size="icon"
                onClick={() => {
                  navigator.clipboard?.writeText(liveUrl).catch(() => {});
                  toast.success("Homepage link copied");
                }}
                aria-label="Copy homepage link"
              >
                <Copy className="size-4" />
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Your school doesn't have a public slug yet.</p>
          )}
        </SectionCard>

        {/* Logo */}
        <SectionCard title="Logo" description="Replaces the default graduation-cap crest. Optional.">
          <input ref={logoInput} type="file" accept={IMAGE_TYPES.join(",")} className="hidden" onChange={(e) => onPick(e, "logo")} />
          <div className="flex items-center gap-4">
            <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-border bg-secondary/40">
              {form.logoUrl ? (
                <img src={form.logoUrl} alt="Logo preview" className="size-full object-contain" />
              ) : (
                <Upload className="size-6 text-muted-foreground" />
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={uploading === "logo"} onClick={() => logoInput.current?.click()}>
                {uploading === "logo" ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
                {form.logoUrl ? "Replace" : "Upload logo"}
              </Button>
              {form.logoUrl ? (
                <Button variant="ghost" size="sm" onClick={() => set("logoUrl", null)}>
                  <Trash2 className="size-3.5" />
                  Remove
                </Button>
              ) : null}
            </div>
          </div>
        </SectionCard>

        {/* Hero image */}
        <SectionCard title="Home page banner photo" description="The big photo at the top of your home page.">
          <input ref={heroInput} type="file" accept={IMAGE_TYPES.join(",")} className="hidden" onChange={(e) => onPick(e, "hero")} />
          <div className="space-y-3">
            <div className="overflow-hidden rounded-xl border border-border bg-secondary/40">
              {form.heroImageUrl ? (
                <img src={form.heroImageUrl} alt="Hero preview" className="aspect-[4/3] w-full object-cover" />
              ) : (
                <div className="grid aspect-[4/3] place-items-center text-sm text-muted-foreground">
                  No photo yet. The banner will use your school colour.
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={uploading === "hero"} onClick={() => heroInput.current?.click()}>
                {uploading === "hero" ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
                {form.heroImageUrl ? "Replace" : "Upload hero photo"}
              </Button>
              {form.heroImageUrl ? (
                <Button variant="ghost" size="sm" onClick={() => set("heroImageUrl", null)}>
                  <Trash2 className="size-3.5" />
                  Remove
                </Button>
              ) : null}
            </div>
          </div>
        </SectionCard>

        {/* Campus photos */}
        <SectionCard
          title="Photo gallery"
          description={`Up to ${MAX_CAMPUS_PHOTOS} photos of your students, campus, events and facilities. Shown on your home page. Until you add photos, no gallery is shown.`}
        >
          <input ref={campusInput} type="file" accept={IMAGE_TYPES.join(",")} className="hidden" onChange={(e) => onPick(e, "campus")} />
          <div className="grid grid-cols-3 gap-2">
            {form.campusPhotos.map((url, i) => (
              <div key={url} className="group relative overflow-hidden rounded-lg border border-border">
                <img src={url} alt={`Campus photo ${i + 1}`} className="aspect-square w-full object-cover" />
                <button
                  type="button"
                  onClick={() => set("campusPhotos", form.campusPhotos.filter((u) => u !== url))}
                  className="absolute right-1 top-1 rounded-md bg-background/90 p-1 text-foreground opacity-0 transition-opacity group-hover:opacity-100"
                  aria-label={`Remove photo ${i + 1}`}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
            {form.campusPhotos.length < MAX_CAMPUS_PHOTOS ? (
              <button
                type="button"
                onClick={() => campusInput.current?.click()}
                disabled={uploading === "campus"}
                className="grid aspect-square place-items-center gap-1 rounded-lg border border-dashed border-border text-xs text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
              >
                {uploading === "campus" ? (
                  <Loader2 className="size-5 animate-spin" />
                ) : (
                  <>
                    <ImagePlus className="size-5" />
                    Add photo
                  </>
                )}
              </button>
            ) : null}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            PNG, JPEG, WebP or GIF · up to 5 MB each. Uploads happen immediately;
            press Save to publish them to your homepage.
          </p>
        </SectionCard>
      </div>
    </div>

    {/* Save bar: always in reach, also on phones */}
    <div className="sticky bottom-[4.5rem] z-20 lg:bottom-3">
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card/95 px-4 py-3 shadow-lg backdrop-blur">
        <p className="hidden text-sm text-muted-foreground sm:block">Photos upload straight away. Press Save to publish your changes.</p>
        <div className="ml-auto flex items-center gap-2">
          {liveUrl ? (
            <Button variant="outline" asChild>
              <a href={liveUrl} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" /> View website
              </a>
            </Button>
          ) : null}
          <Button onClick={save} disabled={saving || loadingSettings}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>
    </div>
    </div>
  );
}
