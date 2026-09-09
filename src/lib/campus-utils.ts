/**
 * Shared utility for campus-aware Student ID generation.
 *
 * Single-campus schools keep the existing format: SPL/YY/NNNN
 * Multi-campus schools use: SPL/CAMPUS_CODE/YY/NNNN
 *
 * Existing IDs are never changed retroactively — this only applies to
 * newly generated IDs going forward.
 */

/**
 * Generates a Student ID (admission number).
 * @param campusCount - Number of non-archived campuses for the school
 * @param campusCode - The campus_code of the pupil's campus (e.g. "MAIN", "ANNEX")
 */
export function generateAdmissionNumber(
  campusCount: number,
  campusCode?: string | null,
): string {
  const year = new Date().getFullYear().toString().slice(2);
  const random = Math.floor(1000 + Math.random() * 8999);
  if (campusCount > 1 && campusCode) {
    return `SPL/${campusCode}/${year}/${random}`;
  }
  return `SPL/${year}/${random}`;
}
