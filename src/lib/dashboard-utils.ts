/**
 * Pure utility functions shared across dashboards.
 * These are NOT data — they are formatting / grading helpers.
 */

/**
 * Title-cases a person's name for DISPLAY ONLY (stored data stays as typed).
 * "david joe" -> "David Joe", "DAVID JOE" -> "David Joe",
 * but mixed-case words like "McDonald" or "O'Brien" are preserved as typed.
 */
export function titleCaseName(name: string | null | undefined): string {
  if (!name) return "";
  return name
    .split(/(\s+)/)
    .map((word) => {
      if (!/^[A-Za-z]+$/.test(word)) return word; // punctuation / whitespace untouched
      if (word === word.toLowerCase())
        return word.charAt(0).toUpperCase() + word.slice(1);
      if (word === word.toUpperCase())
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      return word; // mixed case as typed — don't mangle "McDonald"
    })
    .join("");
}

/** Formats an ISO date string (YYYY-MM-DD) as e.g. "04 Sep 2026". */
export function formatDate(iso: string): string {
  if (!iso) return "—";
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Formats an ISO datetime as a readable date+time. */
export function formatDateTime(iso: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Naira currency formatter. */
export function naira(n: number): string {
  return "₦" + n.toLocaleString("en-NG");
}

/** Kobo → Naira conversion. */
export function koboToNaira(kobo: number): number {
  return Math.round(kobo / 100);
}

export type GradeInfo = { grade: string; remark: string };

/** WAEC-style grading. */
export function waecGrade(total: number): GradeInfo {
  if (total >= 75) return { grade: "A1", remark: "Excellent" };
  if (total >= 70) return { grade: "B2", remark: "Very Good" };
  if (total >= 65) return { grade: "B3", remark: "Good" };
  if (total >= 60) return { grade: "C4", remark: "Credit" };
  if (total >= 55) return { grade: "C5", remark: "Credit" };
  if (total >= 50) return { grade: "C6", remark: "Credit" };
  if (total >= 45) return { grade: "D7", remark: "Pass" };
  if (total >= 40) return { grade: "E8", remark: "Pass" };
  return { grade: "F9", remark: "Fail" };
}

export const GRADE_BOUNDARIES = [
  { grade: "A1", min: 75, max: 100, remark: "Excellent" },
  { grade: "B2", min: 70, max: 74, remark: "Very Good" },
  { grade: "B3", min: 65, max: 69, remark: "Good" },
  { grade: "C4", min: 60, max: 64, remark: "Credit" },
  { grade: "C5", min: 55, max: 59, remark: "Credit" },
  { grade: "C6", min: 50, max: 54, remark: "Credit" },
  { grade: "D7", min: 45, max: 49, remark: "Pass" },
  { grade: "E8", min: 40, max: 44, remark: "Pass" },
  { grade: "F9", min: 0, max: 39, remark: "Fail" },
];

export const TRAIT_CATEGORIES = [
  "Punctuality",
  "Neatness",
  "Class Participation",
  "Respect for Others",
  "Attentiveness",
];

export const DEFAULT_SUBJECTS = [
  "English Studies",
  "Mathematics",
  "Basic Science",
  "Basic Technology",
  "Social Studies",
  "Civic Education",
  "Physical and Health Education",
  "Computer Studies",
];

export const DEFAULT_TRAITS = ["Punctuality", "Neatness", "Cooperation", "Honesty", "Leadership"];

export const HOUSE_SWATCHES = [
  { name: "Crimson", value: "#B3352B" },
  { name: "Cobalt", value: "#2E4A7D" },
  { name: "Forest", value: "#2F6B4F" },
  { name: "Amber", value: "#C08A2E" },
  { name: "Violet", value: "#6A4C93" },
  { name: "Slate", value: "#5B6472" },
];

/** Generates a random admission number. */
export function generateStudentId(): string {
  const n = Math.floor(500 + Math.random() * 480);
  return `GHA/26/0${n}`;
}

/** Generates a random link code for parent-pupil linking. */
export function generateLinkCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i += 1) out += chars[Math.floor(Math.random() * chars.length)];
  return `LNK-${out}`;
}

/** Returns the outstanding amount for a pupil with fee info. */
export function outstanding(feeTotal: number, paid: number): number {
  return Math.max(0, feeTotal - paid);
}

/**
 * True for money parents paid TO the school (fees). Licence, management-fee and
 * add-on payments are the school paying SchoolPay Lite and must never be counted
 * as fee collections.
 */
export function isSchoolFeePayment(p: { pupil_id: string | null; payment_type: string | null }): boolean {
  return !!p.pupil_id && (p.payment_type == null || p.payment_type === "fees");
}
