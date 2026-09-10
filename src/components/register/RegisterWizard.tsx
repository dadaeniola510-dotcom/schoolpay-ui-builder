import { useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { PRICING_TIERS, formatNaira, type PricingTier } from "@/lib/pricing";
import { useAuth } from "@/lib/auth-context";
import { registerSchoolServer } from "@/lib/register.server";

type FileData = { name: string; base64: string } | null;

type FormState = {
  tier: PricingTier;
  schoolName: string;
  schoolAddress: string;
  schoolState: string;
  schoolPhone: string;
  schoolEmail: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  ownerPassword: string;
  ownerPasswordConfirm: string;
  principalName: string;
  principalEmail: string;
  principalPhone: string;
  cacNumber: string;
  cacDoc: FileData;
  moeNumber: string;
  moeDoc: FileData;
  pupilEstimate: string;
};

const initialState: FormState = {
  tier: "Starter",
  schoolName: "",
  schoolAddress: "",
  schoolState: "",
  schoolPhone: "",
  schoolEmail: "",
  ownerName: "",
  ownerEmail: "",
  ownerPhone: "",
  ownerPassword: "",
  ownerPasswordConfirm: "",
  principalName: "",
  principalEmail: "",
  principalPhone: "",
  cacNumber: "",
  cacDoc: null,
  moeNumber: "",
  moeDoc: null,
  pupilEstimate: "",
};

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const isPhone = (v: string) => /^[0-9+\s()-]{7,20}$/.test(v.trim());

type Errors = Partial<Record<keyof FormState | "verification", string>>;

function validate(stepLabel: string, f: FormState): Errors {
  const e: Errors = {};
  if (stepLabel === "School details") {
    if (!f.schoolName.trim()) e.schoolName = "Enter your school name.";
    if (!f.schoolAddress.trim()) e.schoolAddress = "Enter the school address.";
    if (!f.schoolState.trim()) e.schoolState = "Enter the state.";
    if (!isPhone(f.schoolPhone)) e.schoolPhone = "Enter a valid phone number.";
    if (!isEmail(f.schoolEmail)) e.schoolEmail = "Enter a valid email address.";
    if (!f.pupilEstimate.trim() || Number.isNaN(Number(f.pupilEstimate)))
      e.pupilEstimate = "Enter an estimated pupil count.";
  }
  if (stepLabel === "Contacts") {
    if (!f.ownerName.trim()) e.ownerName = "Enter the owner's full name.";
    if (!isEmail(f.ownerEmail)) e.ownerEmail = "Enter a valid email address.";
    if (!isPhone(f.ownerPhone)) e.ownerPhone = "Enter a valid phone number.";
    if (f.ownerPassword.length < 8) e.ownerPassword = "Use at least 8 characters.";
    if (f.ownerPasswordConfirm !== f.ownerPassword)
      e.ownerPasswordConfirm = "Passwords do not match.";
    if (!f.principalName.trim()) e.principalName = "Enter the principal's full name.";
    if (!isEmail(f.principalEmail)) e.principalEmail = "Enter a valid email address.";
    if (!isPhone(f.principalPhone)) e.principalPhone = "Enter a valid phone number.";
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

function FileField({
  id,
  label,
  fileData,
  onFile,
  hint,
}: {
  id: string;
  label: string;
  fileData: FileData;
  onFile: (file: FileData) => void;
  hint?: string | undefined;
}) {
  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0];
    if (!selected) {
      onFile(null);
      return;
    }
    if (selected.size > MAX_FILE_SIZE) {
      onFile(null);
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(",")[1] ?? "";
      onFile({ name: selected.name, base64 });
    };
    reader.readAsDataURL(selected);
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
          accept="image/*,application/pdf"
          onChange={handleFile}
          className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-lg file:border file:border-border file:bg-card file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground"
        />
      </div>
      {fileData ? (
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

  const set = <K extends keyof FormState>(key: K) => (value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  // Free tier skips the verification step entirely.
  const steps = useMemo(() => {
    const base = ["School details", "Contacts"];
    if (form.tier !== "Free") base.push("Verification");
    base.push("Review");
    return ["Plan", ...base];
  }, [form.tier]);

  const progress = useMemo(() => ((step + 1) / steps.length) * 100, [step, steps.length]);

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

  const isFree = form.tier === "Free";

  async function submit() {
    setSubmitting(true);
    const result = await registerSchoolServer({
      data: {
        name: form.schoolName.trim(),
        address: form.schoolAddress.trim(),
        state: form.schoolState.trim(),
        phone: form.schoolPhone.trim(),
        email: form.schoolEmail.trim(),
        proprietor: form.ownerName.trim(),
        principalName: form.principalName.trim(),
        principalEmail: form.principalEmail.trim(),
        principalPhone: form.principalPhone.trim(),
        cacNumber: form.cacNumber.trim(),
        moeNumber: form.moeNumber.trim(),
        cacDocBase64: isFree ? undefined : form.cacDoc?.base64,
        cacDocName: isFree ? undefined : form.cacDoc?.name,
        moeDocBase64: isFree ? undefined : form.moeDoc?.base64,
        moeDocName: isFree ? undefined : form.moeDoc?.name,
        selectedTier: form.tier,
        pupilEstimate: Number(form.pupilEstimate) || 0,
        ownerName: form.ownerName.trim(),
        ownerEmail: form.ownerEmail.trim(),
        ownerPhone: form.ownerPhone.trim(),
        ownerPassword: form.ownerPassword,
      },
    });

    if (!result.ok) {
      setSubmitting(false);
      setErrors({ verification: result.error });
      return;
    }

    // Sign in the owner so they reach the waiting room authenticated
    const signInResult = await signIn(form.ownerEmail.trim(), form.ownerPassword);
    if (!signInResult.ok) {
      setSubmitting(false);
      setErrors({ verification: `Registration succeeded but sign-in failed: ${signInResult.error}` });
      return;
    }

    navigate({ to: "/waiting-room" });
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="numeric text-xs tracking-[0.16em] text-muted-foreground uppercase">
          Step {step + 1} of {steps.length}
        </p>
        <p className="text-sm font-medium text-foreground">{steps[step]}</p>
      </div>
      <div
        className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={step + 1}
        aria-valuemin={1}
        aria-valuemax={steps.length}
        aria-label="Registration progress"
      >
        <div
          className="h-full rounded-full bg-brass transition-[width] duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>
      <ol className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground">
        {steps.map((label, i) => (
          <li
            key={label}
            className={i === step ? "font-medium text-foreground" : i < step ? "text-emerald" : ""}
          >
            {i + 1}. {label}
          </li>
        ))}
      </ol>

      <div className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft sm:p-8">
        {step === 0 && (
          <div>
            <h2 className="font-display text-lg font-semibold">Choose your plan</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Pick a tier now — you can change it later. Free tier skips document verification but
              still waits for Admin approval.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {PRICING_TIERS.map((t) => (
                <button
                  key={t.name}
                  type="button"
                  onClick={() => set("tier")(t.name)}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    form.tier === t.name
                      ? "border-brass bg-brass-soft/50 ring-1 ring-brass/40"
                      : "border-border bg-background hover:border-brass/40"
                  }`}
                >
                  <div className="flex items-baseline justify-between">
                    <span className="font-medium text-foreground">{t.name}</span>
                    <span className="numeric text-sm text-foreground">
                      {t.price === 0 ? "Free" : `${formatNaira(t.foundingPrice)}/mo`}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{t.pupils}</p>
                </button>
              ))}
              <button
                type="button"
                onClick={() => set("tier")("Custom")}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  form.tier === "Custom"
                    ? "border-brass bg-brass-soft/50 ring-1 ring-brass/40"
                    : "border-border bg-background hover:border-brass/40"
                }`}
              >
                <div className="flex items-baseline justify-between">
                  <span className="font-medium text-foreground">Custom</span>
                  <span className="text-sm text-muted-foreground">Tailored</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Over 1,000 pupils</p>
              </button>
            </div>
            {isFree ? (
              <p className="mt-4 rounded-lg border border-brass/30 bg-brass-soft/40 px-4 py-3 text-xs text-foreground">
                Free tier: no CAC or State MOE documents required — but your school still goes
                through Admin approval before going live.
              </p>
            ) : null}
          </div>
        )}

        {steps[step] === "School details" && (
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field id="schoolName" label="School name" value={form.schoolName} onChange={set("schoolName")} error={errors.schoolName} placeholder="e.g. Bright Horizon Academy" />
            </div>
            <div className="sm:col-span-2">
              <Field id="schoolAddress" label="School address" value={form.schoolAddress} onChange={set("schoolAddress")} error={errors.schoolAddress} placeholder="Street, city" />
            </div>
            <Field id="schoolState" label="State" value={form.schoolState} onChange={set("schoolState")} error={errors.schoolState} placeholder="Lagos" />
            <Field id="schoolPhone" label="School phone" value={form.schoolPhone} onChange={set("schoolPhone")} error={errors.schoolPhone} placeholder="0803 ..." />
            <Field id="schoolEmail" label="School email" value={form.schoolEmail} onChange={set("schoolEmail")} error={errors.schoolEmail} type="email" placeholder="admin@school.edu.ng" />
            <Field id="pupilEstimate" label="Estimated pupils" value={form.pupilEstimate} onChange={set("pupilEstimate")} error={errors.pupilEstimate} type="number" placeholder="e.g. 320" />
          </div>
        )}

        {steps[step] === "Contacts" && (
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <h3 className="font-display text-base font-semibold">Owner (you)</h3>
            </div>
            <Field id="ownerName" label="Owner full name" value={form.ownerName} onChange={set("ownerName")} error={errors.ownerName} placeholder="e.g. Mr. Tunde Bakare" />
            <Field id="ownerEmail" label="Owner email" value={form.ownerEmail} onChange={set("ownerEmail")} error={errors.ownerEmail} type="email" placeholder="you@email.com" />
            <Field id="ownerPhone" label="Owner phone" value={form.ownerPhone} onChange={set("ownerPhone")} error={errors.ownerPhone} placeholder="0803 ..." />
            <Field id="ownerPassword" label="Password" value={form.ownerPassword} onChange={set("ownerPassword")} error={errors.ownerPassword} type="password" placeholder="At least 8 characters" />
            <Field id="ownerPasswordConfirm" label="Confirm password" value={form.ownerPasswordConfirm} onChange={set("ownerPasswordConfirm")} error={errors.ownerPasswordConfirm} type="password" placeholder="Re-enter password" />

            <div className="sm:col-span-2">
              <h3 className="mt-6 font-display text-base font-semibold">Principal</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                The principal gets an invite to set up their account once your school is approved.
              </p>
            </div>
            <Field id="principalName" label="Principal full name" value={form.principalName} onChange={set("principalName")} error={errors.principalName} placeholder="e.g. Mrs. Adaora Nwosu" />
            <Field id="principalEmail" label="Principal email" value={form.principalEmail} onChange={set("principalEmail")} error={errors.principalEmail} type="email" placeholder="principal@school.edu.ng" />
            <Field id="principalPhone" label="Principal phone" value={form.principalPhone} onChange={set("principalPhone")} error={errors.principalPhone} placeholder="0803 ..." />
          </div>
        )}

        {steps[step] === "Verification" && (
          <div>
            <h2 className="font-display text-lg font-semibold">Verification documents</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Provide either a CAC certificate or a State Ministry of Education approval.
            </p>
            {errors.verification ? (
              <p className="mt-3 text-xs text-destructive">{errors.verification}</p>
            ) : null}
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <Field id="cacNumber" label="CAC registration number" value={form.cacNumber} onChange={set("cacNumber")} placeholder="RC 1234567" />
              <FileField id="cacDoc" label="CAC certificate" fileData={form.cacDoc} onFile={set("cacDoc")} hint="PDF or image, max 5 MB" />
              <Field id="moeNumber" label="State MOE approval number" value={form.moeNumber} onChange={set("moeNumber")} placeholder="MOE/..." />
              <FileField id="moeDoc" label="MOE approval document" fileData={form.moeDoc} onFile={set("moeDoc")} hint="PDF or image, max 5 MB" />
            </div>
          </div>
        )}

        {steps[step] === "Review" && (
          <div>
            <h2 className="font-display text-lg font-semibold">Review & submit</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {isFree
                ? "Free tier — no documents required. Your school will wait for Admin approval."
                : "Your documents will be reviewed by a Super Admin before your school is verified."}
            </p>
            <div className="mt-5">
              <Row label="Plan" value={form.tier} />
              <Row label="School" value={form.schoolName} />
              <Row label="Address" value={`${form.schoolAddress}, ${form.schoolState}`} />
              <Row label="Owner" value={form.ownerName} />
              <Row label="Principal" value={form.principalName} />
              {!isFree ? <Row label="CAC / MOE" value={form.cacNumber || form.moeNumber || "—"} /> : null}
              {!isFree && form.cacDoc ? <Row label="CAC certificate" value={form.cacDoc.name} /> : null}
            </div>
          </div>
        )}

        <div className="mt-8 flex items-center justify-between">
          <Button type="button" variant="outline" onClick={back} disabled={step === 0 || submitting}>
            Back
          </Button>
          {step < steps.length - 1 ? (
            <Button type="button" onClick={next}>
              Continue
            </Button>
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
