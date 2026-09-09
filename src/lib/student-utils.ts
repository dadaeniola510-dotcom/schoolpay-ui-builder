/**
 * Shared utilities for student authentication.
 *
 * These are pure functions used by both client code (login mapping) and
 * server functions (account creation), so they live in a plain .ts file
 * that can be imported anywhere.
 */

/** Domain used for synthetic student emails (students don't have real emails). */
export const STUDENT_EMAIL_DOMAIN = "students.schoolpay.ng";

/**
 * Converts a Student ID (e.g. "SPL/26/1234") into a synthetic email
 * that Supabase auth can use internally (e.g. "spl.26.1234@students.schoolpay.ng").
 */
export function syntheticEmailFor(admissionNo: string): string {
  const local = admissionNo.toLowerCase().replace(/\//g, ".");
  return `${local}@${STUDENT_EMAIL_DOMAIN}`;
}

/** Returns true if the identifier looks like a Student ID.
 * Accepts single-campus format SPL/YY/NNNN and multi-campus SPL/CAMPUS/YY/NNNN. */
export function isStudentId(identifier: string): boolean {
  return /^SPL\/([A-Z0-9]+\/)?\d{2}\/\d{4}$/i.test(identifier.trim());
}

/**
 * Generates a random 8-character password using unambiguous characters
 * (no 0/O, 1/l/I). Shown once to the teacher after student creation.
 */
export function generatePassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  let pwd = "";
  for (let i = 0; i < 8; i++) {
    pwd += chars[Math.floor(Math.random() * chars.length)];
  }
  return pwd;
}
