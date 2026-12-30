import { Link, useNavigate } from "@tanstack/react-router";
import { GraduationCap, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { LICENCE_PRICE, formatNaira, tierForPupilCount } from "@/lib/pricing";
import { QuoteCalculator } from "@/components/pricing/QuoteCalculator";
import { SCHOOL_TYPE_INFO } from "@/lib/default-classes";
import { extractLogoPalette } from "@/lib/logo-colors";
import { useAuth } from "@/lib/auth-context";
import { registerSchoolServer, type RegisterSchoolInput } from "@/lib/register.server";

type FileData = { name: string; base64: string; contentType: string } | null;

const NIGERIAN_STATES = [
  "Abia","Adamawa","Akwa Ibom","Anambra","Bauchi","Bayelsa","Benue","Borno","Cross River","Delta",
  "Ebonyi","Edo","Ekiti","Enugu","FCT Abuja","Gombe","Imo","Jigawa","Kaduna","Kano","Katsina",
  "Kebbi","Kogi","Kwara","Lagos","Nasarawa","Niger","Ogun","Ondo","Osun","Oyo","Plateau",
  "Rivers","Sokoto","Taraba","Yobe","Zamfara",
];

type SchoolType = "primary" | "secondary" | "combined";

type FormState = {
  // Account
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  ownerPassword: string;
  ownerPasswordConfirm: string;
  termsAccepted: boolean;
  // School
  schoolName: string;
  schoolType: SchoolType | "";
  schoolAddress: string;
  schoolState: string;
  schoolPhone: string;
  schoolEmail: string;
  pupilEstimate: string;
  existingWebsite: string;
  // Branding
  brandPrimary: string;
  brandSecondary: string;
  brandAccent: string;
  brandMotto: string;
  brandLogo: FileData;
  // Structure
  structure: "single" | "multi";
  ownerIsPrincipal: boolean;
  campusNames: string[];
  // Verification
  cacNumber: string;
  cacDoc: FileData;
  moeNumber: string;
  moeDoc: FileData;
};

const initialState: FormState = {
  ownerName: "",
  ownerEmail: "",
  ownerPhone: "",
  ownerPassword: "",
  ownerPasswordConfirm: "",
  termsAccepted: false,
  schoolName: "",
  schoolType: "",
  schoolAddress: "",
  schoolState: "",
  schoolPhone: "",
  schoolEmail: "",
  pupilEstimate: "",
  existingWebsite: "",
  brandPrimary: "#12213b",
  brandSecondary: "#1f4d3d",
  brandAccent: "#b8935b",
  brandMotto: "",
  brandLogo: null,
  structure: "single",
  ownerIsPrincipal: false,
  campusNames: ["Main Campus", ""],
  cacNumber: "",
  cacDoc: null,
  moeNumber: "",
  moeDoc: null,
};

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const isPhone = (v: string) => /^[0-9+\s()-]{7,20}$/.test(v.trim());

type Errors = Partial<Record<keyof FormState | "verification" | "logo" | "campuses", string>>;

function validate(stepLabel: string, f: FormState): Errors {
  const e: Errors = {};
  if (stepLabel === "Your account") {
    if (!f.ownerName.trim()) e.ownerName = "Enter your full name.";
    if (!isEmail(f.ownerEmail)) e.ownerEmail = "Enter a valid email address.";
    if (!isPhone(f.ownerPhone)) e.ownerPhone = "Enter a valid phone number.";
    if (f.ownerPassword.length < 8) e.ownerPassword = "Use at least 8 characters.";
    if (f.ownerPasswordConfirm !== f.ownerPassword) e.ownerPasswordConfirm = "Passwords do not match.";
    if (!f.termsAccepted) e.termsAccepted = "Please accept the Terms and Privacy Policy to continue.";
  }
  if (stepLabel === "Your school") {
    if (!f.schoolName.trim()) e.schoolName = "Enter your school name.";
    if (!f.schoolType) e.schoolType = "Choose your school type.";
    if (!f.schoolAddress.trim()) e.schoolAddress = "Enter the school address.";
    if (!f.schoolState) e.schoolState = "Choose the state.";
    if (!isPhone(f.schoolPhone)) e.schoolPhone = "Enter a valid phone number.";
    if (!isEmail(f.schoolEmail)) e.schoolEmail = "Enter a valid email address.";
    if (!(Number(f.pupilEstimate) >= 1)) e.pupilEstimate = "Enter an estimated pupil count.";
    if (f.existingWebsite.trim() && !/^https?:\/\/\S+\.\S+/i.test(f.existingWebsite.trim()))
      e.existingWebsite = "Start with http:// or https://";
  }
  if (stepLabel === "School structure" && f.structure === "multi") {
    const names = f.campusNames.map((n) => n.trim()).filter(Boolean);
    if (names.length < 2) e.campuses = "Add at least two campuses.";
    else if (new Set(names.map((n) => n.toLowerCase())).size !== names.length)
      e.campuses = "Campus names must be different.";
  }
  if (stepLabel === "Verification") {
    const cacOk = f.cacNumber.trim() !== "" && f.cacDoc != null;
    const moeOk = f.moeNumber.trim() !== "" && f.moeDoc != null;
    if (!cacOk && !moeOk)
      e.verification =
        "Provide either a CAC number with its certificate, or a State Ministry of Education number with its approval document.";
  }
  return e;
}

const fieldClass =
  "mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70";

function Field({
  id,
  label,
  value,
  onChange,
  error,
  type = "text",
  placeholder,
  autoComplete,
  textarea,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string | undefined;
  type?: string | undefined;
  placeholder?: string | undefined;
  autoComplete?: string | undefined;
  textarea?: boolean | undefined;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-sm font-medium text-foreground">
        {label}
      </label>
      {textarea ? (
        <textarea
          id={id}
          rows={3}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className={fieldClass}
        />
      ) : (
        <input
          id={id}
          type={type}
          value={value}
          placeholder={placeholder}
          autoComplete={autoComplete}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          className={fieldClass}
        />
      )}
      {error ? <p className="mt-1.5 text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

function ColorField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-sm font-medium text-foreground">
        {label}
      </label>
      <div className="mt-2 flex items-center gap-2 rounded-xl border border-input bg-background px-3 py-2">
        <input
          id={id}
          type="color"
          value={HEX_COLOR.test(value) ? value : "#000000"}
          onChange={(e) => onChange(e.target.value)}
          className="size-8 shrink-0 cursor-pointer rounded-md border border-border bg-transparent p-0"
          aria-label={label}
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
          placeholder="#12213b"
        />
      </div>
    </div>
  );
}

function readFile(selected: File): Promise<NonNullable<FileData>> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read failed"));
    reader.onload = () => {
      const result = reader.result as string;
      resolve({ name: selected.name, base64: result.split(",")[1] ?? "", contentType: selected.type });
    };
    reader.readAsDataURL(selected);
  });
}

function FileField({
  id,
  label,
  fileData,
  onFile,
  hint,
  accept = "image/png,image/jpeg,image/webp,application/pdf",
  maxBytes = MAX_FILE_SIZE,
}: {
  id: string;
  label: string;
  fileData: FileData;
  onFile: (file: FileData, raw?: File) => void;
  hint?: string | undefined;
  accept?: string;
  maxBytes?: number;
}) {
  const [problem, setProblem] = useState<string | null>(null);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0];
    setProblem(null);
    if (!selected) {
      onFile(null);
      return;
    }
    if (!accept.split(",").includes(selected.type)) {
      setProblem("That file type is not supported.");
      onFile(null);
      e.target.value = "";
      return;
    }
    if (selected.size > maxBytes) {
      setProblem(`File is too large (max ${Math.round(maxBytes / 1024 / 1024)} MB).`);
      onFile(null);
      e.target.value = "";
      return;
    }
    try {
      onFile(await readFile(selected), selected);
    } catch {
      setProblem("Could not read that file. Please try another.");
      onFile(null);
    }
  }

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-sm font-medium text-foreground">
        {label}
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-border bg-background px-3.5 py-3">
        <input
          id={id}
          type="file"
          accept={accept}
          onChange={handleFile}
          className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-lg file:border file:border-border file:bg-card file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground"
        />
      </div>
      {problem ? (
        <p className="mt-1.5 text-xs text-destructive">{problem}</p>
      ) : fileData ? (
        <p className="mt-1.5 text-xs text-emerald">Selected: {fileData.name}</p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-2 border-b border-border/70 py-2.5 last:border-0">
      <span className="text-xs tracking-wide text-muted-foreground uppercase">{label}</span>
      <span className="max-w-[60%] text-right text-sm break-words text-foreground">
        {value || "—"}
      </span>
    </div>
  );
}

export function RegisterWizard() {
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormState>(initialState);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [detected, setDetected] = useState(false);

  const set = <K extends keyof FormState>(key: K) => (value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const steps = useMemo(
    () => ["Your account", "Your school", "Logo & colours", "School structure", "Verification", "Review"],
    [],
  );
  const progress = useMemo(() => ((step + 1) / steps.length) * 100, [step, steps.length]);
  const tier = tierForPupilCount(Number(form.pupilEstimate) || 0);

  const next = () => {
    const e = validate(steps[step] ?? "", form);
    setErrors(e);
    if (Object.keys(e).length === 0) {
      setStep((s) => Math.min(s + 1, steps.length - 1));
      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };
  const back = () => {
    setErrors({});
    setStep((s) => Math.max(s - 1, 0));
  };

  async function onLogo(file: FileData, raw?: File) {
    set("brandLogo")(file);
    setDetected(false);
    if (!file || !raw) return;
    const palette = await extractLogoPalette(raw);
    if (palette) {
      setForm((prev) => ({
        ...prev,
        brandPrimary: palette.primary,
        brandSecondary: palette.secondary,
        brandAccent: palette.accent,
      }));
      setDetected(true);
    }
  }

  const setCampus = (i: number, v: string) =>
    set("campusNames")(form.campusNames.map((n, idx) => (idx === i ? v : n)));

  async function submit() {
    setSubmitting(true);
    const campusNames = form.campusNames.map((n) => n.trim()).filter(Boolean);
    const result = await registerSchoolServer({
      data: {
        name: form.schoolName.trim(),
        schoolType: form.schoolType as SchoolType,
        address: form.schoolAddress.trim(),
        state: form.schoolState,
        phone: form.schoolPhone.trim(),
        email: form.schoolEmail.trim(),
        existingWebsiteUrl: form.existingWebsite.trim() || undefined,
        pupilEstimate: Number(form.pupilEstimate) || 0,
        structure: form.structure,
        ownerIsPrincipal: form.structure === "single" && form.ownerIsPrincipal,
        campusNames: form.structure === "multi" ? campusNames : undefined,
        cacNumber: form.cacNumber.trim(),
        moeNumber: form.moeNumber.trim(),
        cacDocBase64: form.cacDoc?.base64,
        cacDocName: form.cacDoc?.name,
        cacDocContentType: form.cacDoc?.contentType,
        moeDocBase64: form.moeDoc?.base64,
        moeDocName: form.moeDoc?.name,
        moeDocContentType: form.moeDoc?.contentType,
        ownerName: form.ownerName.trim(),
        ownerEmail: form.ownerEmail.trim(),
        ownerPhone: form.ownerPhone.trim(),
        ownerPassword: form.ownerPassword,
        termsAccepted: form.termsAccepted,
        brandingPrimaryColor: HEX_COLOR.test(form.brandPrimary) ? form.brandPrimary : undefined,
        brandingSecondaryColor: HEX_COLOR.test(form.brandSecondary) ? form.brandSecondary : undefined,
        brandingAccentColor: HEX_COLOR.test(form.brandAccent) ? form.brandAccent : undefined,
        brandingMotto: form.brandMotto.trim() || undefined,
        brandingLogoBase64: form.brandLogo?.base64,
        brandingLogoName: form.brandLogo?.name,
        brandingLogoContentType: form.brandLogo?.contentType,
      } as RegisterSchoolInput,
    });

    if (!result.ok) {
      setSubmitting(false);
      setErrors({ verification: result.error });
      return;
    }

    const signInResult = await signIn(form.ownerEmail.trim(), form.ownerPassword);
    if (!signInResult.ok) {
      setSubmitting(false);
      setErrors({ verification: `Registration succeeded but sign-in failed: ${signInResult.error}` });
      return;
    }
    navigate({ to: "/waiting-room" });
  }

  const label = steps[step];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="numeric text-xs tracking-[0.16em] text-muted-foreground uppercase">
          Step {step + 1} of {steps.length}
        </p>
        <p className="text-sm font-medium text-foreground">{label}</p>
      </div>
      <div
        className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={step + 1}
        aria-valuemin={1}
        aria-valuemax={steps.length}
        aria-label="Registration progress"
      >
        <div className="h-full rounded-full bg-brass transition-[width] duration-500" style={{ width: `${progress}%` }} />
      </div>
      <ol className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground">
        {steps.map((l, i) => (
          <li key={l} className={i === step ? "font-medium text-foreground" : i < step ? "text-emerald" : ""}>
            {i + 1}. {l}
          </li>
        ))}
      </ol>

      <div className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft sm:p-8">
        {label === "Your account" && (
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <h2 className="font-display text-lg font-semibold">Create your owner account</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                You will use this email and password to sign in and to check your application status.
              </p>
            </div>
            <Field id="ownerName" label="Full name" value={form.ownerName} onChange={set("ownerName")} error={errors.ownerName} autoComplete="name" placeholder="e.g. Mr. Tunde Bakare" />
            <Field id="ownerEmail" label="Email" value={form.ownerEmail} onChange={set("ownerEmail")} error={errors.ownerEmail} type="email" autoComplete="email" placeholder="you@email.com" />
            <Field id="ownerPhone" label="Phone number" value={form.ownerPhone} onChange={set("ownerPhone")} error={errors.ownerPhone} type="tel" autoComplete="tel" placeholder="0803 ..." />
            <div className="hidden sm:block" />
            <Field id="ownerPassword" label="Password" value={form.ownerPassword} onChange={set("ownerPassword")} error={errors.ownerPassword} type="password" autoComplete="new-password" placeholder="At least 8 characters" />
            <Field id="ownerPasswordConfirm" label="Confirm password" value={form.ownerPasswordConfirm} onChange={set("ownerPasswordConfirm")} error={errors.ownerPasswordConfirm} type="password" autoComplete="new-password" placeholder="Re-enter password" />
            <div className="sm:col-span-2">
              <label className="flex items-start gap-2.5 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={form.termsAccepted}
                  onChange={(e) => set("termsAccepted")(e.target.checked)}
                  className="mt-0.5 size-4 shrink-0 accent-[var(--brass-gold)]"
                />
                <span>
                  I agree to the{" "}
                  <Link to="/terms" target="_blank" className="underline underline-offset-4">Terms of Service</Link>{" "}
                  and{" "}
                  <Link to="/privacy" target="_blank" className="underline underline-offset-4">Privacy Policy</Link>.
                </span>
              </label>
              {errors.termsAccepted ? <p className="mt-1.5 text-xs text-destructive">{errors.termsAccepted}</p> : null}
            </div>
          </div>
        )}

        {label === "Your school" && (
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field id="schoolName" label="School name" value={form.schoolName} onChange={set("schoolName")} error={errors.schoolName} placeholder="e.g. Bright Horizon Academy" />
            </div>
            <div className="sm:col-span-2">
              <p className="block text-sm font-medium text-foreground">What does your school teach?</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {(["primary", "secondary", "combined"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => set("schoolType")(v)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      form.schoolType === v ? "border-brass bg-brass-soft/50 ring-1 ring-brass/40" : "border-border bg-background hover:border-brass/40"
                    }`}
                  >
                    <span className="block text-sm font-medium">{SCHOOL_TYPE_INFO[v].label}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{SCHOOL_TYPE_INFO[v].classes}</span>
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">We set up your classes to match. You can rename, add or remove classes later.</p>
              {errors.schoolType ? <p className="mt-1.5 text-xs text-destructive">{errors.schoolType}</p> : null}
            </div>
            <div className="sm:col-span-2">
              <Field id="schoolAddress" label="School address" value={form.schoolAddress} onChange={set("schoolAddress")} error={errors.schoolAddress} placeholder="Street, town" />
            </div>
            <div className="min-w-0">
              <label htmlFor="schoolState" className="block text-sm font-medium text-foreground">State</label>
              <select id="schoolState" value={form.schoolState} onChange={(e) => set("schoolState")(e.target.value)} className={fieldClass}>
                <option value="">Select state</option>
                {NIGERIAN_STATES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
              {errors.schoolState ? <p className="mt-1.5 text-xs text-destructive">{errors.schoolState}</p> : null}
            </div>
            <Field id="schoolPhone" label="School phone" value={form.schoolPhone} onChange={set("schoolPhone")} error={errors.schoolPhone} type="tel" placeholder="0803 ..." />
            <Field id="schoolEmail" label="School email" value={form.schoolEmail} onChange={set("schoolEmail")} error={errors.schoolEmail} type="email" placeholder="admin@school.edu.ng" />
            <div>
              <Field id="pupilEstimate" label="Estimated number of pupils" value={form.pupilEstimate} onChange={set("pupilEstimate")} error={errors.pupilEstimate} type="number" placeholder="e.g. 320" />
            </div>
            <div className="rounded-xl border border-gold/40 bg-gold/10 p-3.5 text-sm sm:col-span-2" role="note">
              <strong>Important:</strong> the details you give here are used to work out your school&apos;s price. Please enter your real
              pupil count. Your price is shown below and is confirmed before you pay anything.
            </div>
            {Number(form.pupilEstimate) >= 1 ? (
              <div className="rounded-2xl border border-border bg-card p-4 sm:col-span-2 sm:p-5">
                <p className="font-display text-base font-semibold">Your custom price</p>
                <QuoteCalculator pupils={Number(form.pupilEstimate)} className="mt-1" />
              </div>
            ) : null}
            <div className="sm:col-span-2">
              <Field id="existingWebsite" label="Current school website (optional)" value={form.existingWebsite} onChange={set("existingWebsite")} error={errors.existingWebsite} placeholder="https://yourschool.edu.ng" />
              <p className="mt-1.5 text-xs text-muted-foreground">If you have one, we will help move your content over once you are approved.</p>
            </div>
          </div>
        )}

        {label === "Logo & colours" && (
          <div>
            <h2 className="font-display text-lg font-semibold">Your school&apos;s look</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Upload or snap your logo and we will pick your school colours from it. These colours
              style your school&apos;s portal and public homepage. Optional, and easy to change later.
            </p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <FileField
                  id="brandLogo"
                  label="School logo"
                  fileData={form.brandLogo}
                  onFile={(f, raw) => void onLogo(f, raw)}
                  accept="image/png,image/jpeg,image/webp"
                  maxBytes={2 * 1024 * 1024}
                  hint="Take a photo or choose a PNG, JPEG or WebP, max 2 MB"
                />
                {detected ? (
                  <p className="mt-1.5 text-xs text-emerald">Colours detected from your logo. Adjust any of them if you like.</p>
                ) : form.brandLogo ? (
                  <p className="mt-1.5 text-xs text-muted-foreground">We could not find clear colours in this logo. Choose them below.</p>
                ) : null}
              </div>
              <ColorField id="brandPrimary" label="Main colour" value={form.brandPrimary} onChange={set("brandPrimary")} />
              <ColorField id="brandAccent" label="Accent colour" value={form.brandAccent} onChange={set("brandAccent")} />
              <ColorField id="brandSecondary" label="Second colour" value={form.brandSecondary} onChange={set("brandSecondary")} />
              <div className="sm:col-span-2">
                <Field id="brandMotto" label="School motto (optional)" value={form.brandMotto} onChange={set("brandMotto")} placeholder="e.g. Knowledge · Integrity · Excellence" />
              </div>
              <div className="sm:col-span-2">
                <div className="rounded-xl border border-border bg-background p-4">
                  <p className="mb-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">Live preview</p>
                  <div className="flex items-center gap-3 rounded-lg p-4 text-white" style={{ background: form.brandPrimary }}>
                    {form.brandLogo ? (
                      <img src={`data:${form.brandLogo.contentType};base64,${form.brandLogo.base64}`} alt="Logo preview" className="size-9 rounded-lg bg-white/90 object-contain p-0.5" />
                    ) : (
                      <span className="grid size-9 place-items-center rounded-lg" style={{ background: form.brandAccent, color: form.brandPrimary }}>
                        <GraduationCap className="size-5" />
                      </span>
                    )}
                    <div className="leading-tight">
                      <p className="font-display text-base font-semibold">{form.schoolName || "Your School Name"}</p>
                      {form.brandMotto ? <p className="text-[11px] opacity-75">{form.brandMotto}</p> : null}
                    </div>
                    <span className="ml-auto rounded-full px-3 py-1 text-xs font-medium" style={{ background: form.brandAccent, color: form.brandPrimary }}>
                      Parent login
                    </span>
                  </div>
                  <div className="mt-3 flex gap-2">
                    {[form.brandPrimary, form.brandSecondary, form.brandAccent].map((c, i) => (
                      <span key={i} className="size-6 rounded-full border border-border" style={{ background: c }} />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {label === "School structure" && (
          <div>
            <h2 className="font-display text-lg font-semibold">How is your school set up?</h2>
            <p className="mt-1 text-sm text-muted-foreground">This decides how your dashboard is organised.</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {([
                ["single", "One school", "One location. You oversee it, a principal runs it day to day, with finance staff and teachers."],
                ["multi", "Several campuses", "Each campus has its own principal. An optional School Manager can oversee all the principals for you."],
              ] as const).map(([v, t, d]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => set("structure")(v)}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    form.structure === v ? "border-brass bg-brass-soft/50 ring-1 ring-brass/40" : "border-border bg-background hover:border-brass/40"
                  }`}
                >
                  <p className="font-medium text-foreground">{t}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{d}</p>
                </button>
              ))}
            </div>
            {form.structure === "single" && (
              <div className="mt-6 rounded-xl border border-border bg-background p-4">
                <label className="flex items-start gap-2.5 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={form.ownerIsPrincipal}
                    onChange={(e) => set("ownerIsPrincipal")(e.target.checked)}
                    className="mt-0.5 size-4 shrink-0 accent-[var(--brass-gold)]"
                  />
                  <span>
                    <span className="font-medium">I am also the principal.</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      You will use one login with both owner and principal tools. If someone else is the principal,
                      leave this off and invite them from your dashboard. They will set their own password.
                    </span>
                  </span>
                </label>
              </div>
            )}
            {form.structure === "multi" && (
              <div className="mt-6">
                <p className="text-sm font-medium text-foreground">Name your campuses</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  The first one is your main campus. After approval, add a principal for each campus from your dashboard
                  (they set their own password). You can also invite a School Manager, or be the manager yourself.
                </p>
                <div className="mt-3 space-y-2">
                  {form.campusNames.map((n, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        value={n}
                        onChange={(e) => setCampus(i, e.target.value)}
                        placeholder={i === 0 ? "Main Campus" : "e.g. Ikeja Campus"}
                        className={fieldClass + " mt-0"}
                      />
                      {i >= 2 ? (
                        <button type="button" aria-label="Remove campus" onClick={() => set("campusNames")(form.campusNames.filter((_, idx) => idx !== i))} className="rounded-lg p-2 text-muted-foreground hover:bg-muted">
                          <X className="size-4" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
                {form.campusNames.length < 15 ? (
                  <button type="button" onClick={() => set("campusNames")([...form.campusNames, ""])} className="mt-3 inline-flex items-center gap-1.5 text-sm text-foreground underline underline-offset-4">
                    <Plus className="size-4" /> Add another campus
                  </button>
                ) : null}
                {errors.campuses ? <p className="mt-2 text-xs text-destructive">{errors.campuses}</p> : null}
              </div>
            )}
          </div>
        )}

        {label === "Verification" && (
          <div>
            <h2 className="font-display text-lg font-semibold">Verify your school</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Provide either a CAC certificate or a State Ministry of Education approval. Documents are stored privately and only our review team can open them.
            </p>
            {errors.verification ? <p className="mt-3 text-xs text-destructive">{errors.verification}</p> : null}
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <Field id="cacNumber" label="CAC registration number" value={form.cacNumber} onChange={set("cacNumber")} placeholder="RC 1234567" />
              <FileField id="cacDoc" label="CAC certificate" fileData={form.cacDoc} onFile={set("cacDoc")} hint="PDF or image, max 5 MB" />
              <Field id="moeNumber" label="State MOE approval number" value={form.moeNumber} onChange={set("moeNumber")} placeholder="MOE/..." />
              <FileField id="moeDoc" label="MOE approval document" fileData={form.moeDoc} onFile={set("moeDoc")} hint="PDF or image, max 5 MB" />
            </div>
          </div>
        )}

        {label === "Review" && (
          <div>
            <h2 className="font-display text-lg font-semibold">Review &amp; submit</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Our team will review your documents. You can sign in any time to see where your application stands.
            </p>
            {errors.verification ? <p className="mt-3 text-xs text-destructive">{errors.verification}</p> : null}
            <div className="mt-5">
              <Row label="Owner" value={`${form.ownerName} · ${form.ownerEmail}`} />
              <Row label="School" value={form.schoolName} />
              <Row label="Teaches" value={form.schoolType ? `${SCHOOL_TYPE_INFO[form.schoolType].label} (${SCHOOL_TYPE_INFO[form.schoolType].classes.replace("Classes: ", "")})` : ""} />
              <Row label="Address" value={`${form.schoolAddress}, ${form.schoolState}`} />
              <Row label="Pupils" value={`About ${form.pupilEstimate} (${tier.name} size)`} />
              <Row label="Structure" value={form.structure === "multi" ? `${form.campusNames.filter((n) => n.trim()).length} campuses` : form.ownerIsPrincipal ? "One school · you are also the principal" : "One school"} />
              <Row label="Licence" value={`${formatNaira(LICENCE_PRICE)} one-time, paid after approval`} />
              <Row label="CAC / MOE" value={form.cacNumber || form.moeNumber || "—"} />
              {form.existingWebsite ? <Row label="Current website" value={form.existingWebsite} /> : null}
            </div>
          </div>
        )}

        <div className="mt-8 flex items-center justify-between">
          <Button type="button" variant="outline" onClick={back} disabled={step === 0 || submitting}>
            Back
          </Button>
          {step < steps.length - 1 ? (
            <Button type="button" onClick={next}>Continue</Button>
          ) : (
            <Button type="button" onClick={submit} disabled={submitting}>
              {submitting ? "Submitting…" : "Submit registration"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
