import { useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";

type FormState = {
  schoolName: string;
  schoolAddress: string;
  schoolPhone: string;
  schoolEmail: string;
  logoName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  ownerPassword: string;
  ownerPasswordConfirm: string;
  principalName: string;
  principalEmail: string;
  principalPhone: string;
  cacNumber: string;
  cacDocName: string;
  moeNumber: string;
  moeDocName: string;
};

const initialState: FormState = {
  schoolName: "",
  schoolAddress: "",
  schoolPhone: "",
  schoolEmail: "",
  logoName: "",
  ownerName: "",
  ownerEmail: "",
  ownerPhone: "",
  ownerPassword: "",
  ownerPasswordConfirm: "",
  principalName: "",
  principalEmail: "",
  principalPhone: "",
  cacNumber: "",
  cacDocName: "",
  moeNumber: "",
  moeDocName: "",
};

const STEPS = ["School details", "Contacts", "Verification", "Review"];

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const isPhone = (v: string) => /^[0-9+\s()-]{7,20}$/.test(v.trim());

type Errors = Partial<Record<keyof FormState | "verification", string>>;

function validate(step: number, f: FormState): Errors {
  const e: Errors = {};
  if (step === 0) {
    if (!f.schoolName.trim()) e.schoolName = "Enter your school name.";
    if (!f.schoolAddress.trim()) e.schoolAddress = "Enter the school address.";
    if (!isPhone(f.schoolPhone)) e.schoolPhone = "Enter a valid phone number.";
    if (!isEmail(f.schoolEmail)) e.schoolEmail = "Enter a valid email address.";
  }
  if (step === 1) {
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
  if (step === 2) {
    const cacOk = f.cacNumber.trim() !== "" && f.cacDocName !== "";
    const moeOk = f.moeNumber.trim() !== "" && f.moeDocName !== "";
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

function FileField({
  id,
  label,
  fileName,
  onFile,
  hint,
}: {
  id: string;
  label: string;
  fileName: string;
  onFile: (name: string) => void;
  hint?: string | undefined;
}) {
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
          onChange={(e) => onFile(e.target.files?.[0]?.name ?? "")}
          className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-lg file:border file:border-border file:bg-card file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground"
        />
      </div>
      {fileName ? (
        <p className="mt-1.5 text-xs text-emerald">Selected: {fileName}</p>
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
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormState>(initialState);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends keyof FormState>(key: K) => (value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const progress = useMemo(() => ((step + 1) / STEPS.length) * 100, [step]);

  const next = () => {
    const e = validate(step, form);
    setErrors(e);
    if (Object.keys(e).length === 0) {
      setStep((s) => Math.min(s + 1, STEPS.length - 1));
      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const back = () => {
    setErrors({});
    setStep((s) => Math.max(s - 1, 0));
  };

  const submit = () => {
    setSubmitting(true);
    window.setTimeout(() => navigate({ to: "/waiting-room" }), 600);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="numeric text-xs tracking-[0.16em] text-muted-foreground uppercase">
          Step {step + 1} of {STEPS.length}
        </p>
        <p className="text-sm font-medium text-foreground">{STEPS[step]}</p>
      </div>
      <div
        className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={step + 1}
        aria-valuemin={1}
        aria-valuemax={STEPS.length}
        aria-label="Registration progress"
      >
        <div
          className="h-full rounded-full bg-brass transition-[width] duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>
      <ol className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground">
        {STEPS.map((label, i) => (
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
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field
                id="schoolName"
                label="School name"
                value={form.schoolName}
                onChange={set("schoolName")}
                error={errors.schoolName}
                placeholder="Bright Future International School"
              />
            </div>
            <div className="sm:col-span-2">
              <Field
                id="schoolAddress"
                label="School address"
                value={form.schoolAddress}
                onChange={set("schoolAddress")}
                error={errors.schoolAddress}
                placeholder="14 Awolowo Road, Ikoyi, Lagos"
                textarea
              />
            </div>
            <Field
              id="schoolPhone"
              label="School phone"
              value={form.schoolPhone}
              onChange={set("schoolPhone")}
              error={errors.schoolPhone}
              type="tel"
              placeholder="0801 234 5678"
            />
            <Field
              id="schoolEmail"
              label="School email"
              value={form.schoolEmail}
              onChange={set("schoolEmail")}
              error={errors.schoolEmail}
              type="email"
              placeholder="admin@school.edu.ng"
            />
            <div className="sm:col-span-2">
              <FileField
                id="logo"
                label="School logo (optional)"
                fileName={form.logoName}
                onFile={set("logoName")}
                hint="PNG, JPG or PDF. Used on receipts and report cards."
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-8">
            <div>
              <h2 className="font-display text-xl font-semibold text-foreground">Owner contact</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                The owner holds the primary account for this school.
              </p>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <Field
                  id="ownerName"
                  label="Full name"
                  value={form.ownerName}
                  onChange={set("ownerName")}
                  error={errors.ownerName}
                />
                <Field
                  id="ownerEmail"
                  label="Email"
                  type="email"
                  value={form.ownerEmail}
                  onChange={set("ownerEmail")}
                  error={errors.ownerEmail}
                />
                <Field
                  id="ownerPhone"
                  label="Phone"
                  type="tel"
                  value={form.ownerPhone}
                  onChange={set("ownerPhone")}
                  error={errors.ownerPhone}
                />
                <div className="hidden sm:block" />
                <Field
                  id="ownerPassword"
                  label="Password"
                  type="password"
                  autoComplete="new-password"
                  value={form.ownerPassword}
                  onChange={set("ownerPassword")}
                  error={errors.ownerPassword}
                />
                <Field
                  id="ownerPasswordConfirm"
                  label="Confirm password"
                  type="password"
                  autoComplete="new-password"
                  value={form.ownerPasswordConfirm}
                  onChange={set("ownerPasswordConfirm")}
                  error={errors.ownerPasswordConfirm}
                />
              </div>
            </div>

            <div className="border-t border-border/70 pt-8">
              <h2 className="font-display text-xl font-semibold text-foreground">
                Principal contact
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                No password needed — the principal is invited by email once your school is verified.
              </p>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <Field
                  id="principalName"
                  label="Full name"
                  value={form.principalName}
                  onChange={set("principalName")}
                  error={errors.principalName}
                />
                <Field
                  id="principalEmail"
                  label="Email"
                  type="email"
                  value={form.principalEmail}
                  onChange={set("principalEmail")}
                  error={errors.principalEmail}
                />
                <Field
                  id="principalPhone"
                  label="Phone"
                  type="tel"
                  value={form.principalPhone}
                  onChange={set("principalPhone")}
                  error={errors.principalPhone}
                />
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-8">
            <p className="rounded-xl border border-brass/40 bg-brass-soft/40 px-4 py-3 text-sm leading-relaxed text-foreground">
              At least one registry record is required: your CAC certificate{" "}
              <strong className="font-medium">or</strong> your State Ministry of Education approval.
              Providing both speeds up review.
            </p>

            <div>
              <h2 className="font-display text-xl font-semibold text-foreground">
                Corporate Affairs Commission (CAC)
              </h2>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <Field
                  id="cacNumber"
                  label="CAC registration number"
                  value={form.cacNumber}
                  onChange={set("cacNumber")}
                  placeholder="RC 1234567"
                />
                <FileField
                  id="cacDoc"
                  label="CAC certificate"
                  fileName={form.cacDocName}
                  onFile={set("cacDocName")}
                  hint="PDF or image of the certificate."
                />
              </div>
            </div>

            <div className="border-t border-border/70 pt-8">
              <h2 className="font-display text-xl font-semibold text-foreground">
                State Ministry of Education
              </h2>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <Field
                  id="moeNumber"
                  label="Approval / registration number"
                  value={form.moeNumber}
                  onChange={set("moeNumber")}
                  placeholder="LSMOE/PS/00123"
                />
                <FileField
                  id="moeDoc"
                  label="Approval document"
                  fileName={form.moeDocName}
                  onFile={set("moeDocName")}
                  hint="PDF or image of the approval letter."
                />
              </div>
            </div>

            {errors.verification ? (
              <p className="text-sm text-destructive">{errors.verification}</p>
            ) : null}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-8">
            <div>
              <h2 className="font-display text-xl font-semibold text-foreground">School details</h2>
              <div className="mt-3">
                <Row label="Name" value={form.schoolName} />
                <Row label="Address" value={form.schoolAddress} />
                <Row label="Phone" value={form.schoolPhone} />
                <Row label="Email" value={form.schoolEmail} />
                <Row label="Logo" value={form.logoName || "Not provided"} />
              </div>
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold text-foreground">Owner</h2>
              <div className="mt-3">
                <Row label="Name" value={form.ownerName} />
                <Row label="Email" value={form.ownerEmail} />
                <Row label="Phone" value={form.ownerPhone} />
                <Row label="Password" value={"•".repeat(Math.min(form.ownerPassword.length, 12))} />
              </div>
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold text-foreground">Principal</h2>
              <div className="mt-3">
                <Row label="Name" value={form.principalName} />
                <Row label="Email" value={form.principalEmail} />
                <Row label="Phone" value={form.principalPhone} />
              </div>
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold text-foreground">Verification</h2>
              <div className="mt-3">
                <Row label="CAC number" value={form.cacNumber || "Not provided"} />
                <Row label="CAC document" value={form.cacDocName || "Not provided"} />
                <Row label="Ministry number" value={form.moeNumber || "Not provided"} />
                <Row label="Ministry document" value={form.moeDocName || "Not provided"} />
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              Submitting sends your school for Super Admin review. Accounts are created once your
              school is verified.
            </p>
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-6">
          <button
            type="button"
            onClick={back}
            disabled={step === 0}
            className="inline-flex items-center rounded-xl border border-border bg-card px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary disabled:pointer-events-none disabled:opacity-40"
          >
            Back
          </button>
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={next}
              className="inline-flex items-center rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:-translate-y-0.5"
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              onClick={submit}
              disabled={submitting}
              className="inline-flex items-center rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:-translate-y-0.5 disabled:opacity-60"
            >
              {submitting ? "Submitting…" : "Submit for verification"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default RegisterWizard;
