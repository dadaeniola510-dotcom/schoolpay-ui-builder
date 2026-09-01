/**
 * Standard Nigerian school class structure (Creche → Senior Secondary).
 *
 * This is the DEFAULT seed applied to every newly approved school. Each class
 * is stored per-school in the `classes` table, so a principal can rename,
 * reorder, add or remove entries to match their own structure (e.g. KG1/KG2
 * instead of Nursery, or skip Creche entirely).
 *
 * `level` groups classes into broad bands used for filtering elsewhere.
 */
export type DefaultClass = {
  name: string;
  level: string;
};

export const DEFAULT_CLASSES: DefaultClass[] = [
  { name: "Creche", level: "creche" },
  { name: "Pre-Nursery", level: "nursery" },
  { name: "Nursery 1", level: "nursery" },
  { name: "Nursery 2", level: "nursery" },
  { name: "Primary 1", level: "primary" },
  { name: "Primary 2", level: "primary" },
  { name: "Primary 3", level: "primary" },
  { name: "Primary 4", level: "primary" },
  { name: "Primary 5", level: "primary" },
  { name: "Primary 6", level: "primary" },
  { name: "JSS 1 (Junior Secondary School 1)", level: "junior" },
  { name: "JSS 2", level: "junior" },
  { name: "JSS 3", level: "junior" },
  { name: "SS 1 (Senior Secondary School 1)", level: "senior" },
  { name: "SS 2", level: "senior" },
  { name: "SS 3", level: "senior" },
];
