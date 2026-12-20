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

export type SchoolType = "primary" | "secondary" | "combined";

/** Plain-language description of each school type, shared by sign-up and settings. */
export const SCHOOL_TYPE_INFO: Record<SchoolType, { label: string; classes: string; leaders: string }> = {
  primary: {
    label: "Nursery & Primary",
    classes: "Classes: Creche to Primary 6",
    leaders: "Led by a Head Teacher",
  },
  secondary: {
    label: "Secondary",
    classes: "Classes: JSS 1 to SS 3",
    leaders: "Led by a Principal",
  },
  combined: {
    label: "Nursery, Primary & Secondary",
    classes: "Classes: Creche to SS 3",
    leaders: "A Head Teacher for the primary section and a Principal for the secondary section",
  },
};

/** The default classes for a school type. Unknown or missing type gets everything. */
export function defaultClassesFor(type: string | null | undefined): DefaultClass[] {
  if (type === "primary") return DEFAULT_CLASSES.filter((c) => ["creche", "nursery", "primary"].includes(c.level));
  if (type === "secondary") return DEFAULT_CLASSES.filter((c) => ["junior", "senior"].includes(c.level));
  return DEFAULT_CLASSES;
}
