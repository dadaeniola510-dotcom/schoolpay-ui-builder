import { useSyncExternalStore } from "react";

/* -------------------------------------------------------------
 * MOCK ONLY. No database, no auth, no persistence.
 * Everything below is hardcoded sample data for the Teacher UI.
 * ----------------------------------------------------------- */

export type Assignment = {
  id: string;
  className: string;
  subject: string;
  pupils: number;
  periodsPerWeek: number;
  isClassTeacher: boolean;
};

export const teacher = {
  name: "Mrs. Adaeze Okonkwo",
  staffId: "STF-2026-0184",
  school: "Grace Height Academy",
  term: "Second Term, 2025/2026",
};

export const assignments: Assignment[] = [
  {
    id: "a1",
    className: "Primary 5A",
    subject: "Mathematics",
    pupils: 28,
    periodsPerWeek: 5,
    isClassTeacher: true,
  },
  {
    id: "a2",
    className: "Primary 5A",
    subject: "Basic Science",
    pupils: 28,
    periodsPerWeek: 3,
    isClassTeacher: true,
  },
  {
    id: "a3",
    className: "Primary 5B",
    subject: "Mathematics",
    pupils: 26,
    periodsPerWeek: 5,
    isClassTeacher: false,
  },
  {
    id: "a4",
    className: "Primary 6A",
    subject: "Mathematics",
    pupils: 31,
    periodsPerWeek: 4,
    isClassTeacher: false,
  },
];

export type Pupil = {
  id: string;
  studentId: string;
  name: string;
  className: string;
  house: string;
  guardian: string;
  linkCode: string;
  hasStudentLogin: boolean;
};

export const initialPupils: Pupil[] = [
  {
    id: "p1",
    studentId: "GHA/25/0412",
    name: "Chidera Nwosu",
    className: "Primary 5A",
    house: "Emerald",
    guardian: "Mr. E. Nwosu",
    linkCode: "LNK-4F92QA",
    hasStudentLogin: true,
  },
  {
    id: "p2",
    studentId: "GHA/25/0418",
    name: "Ifeoluwa Adeyemi",
    className: "Primary 5A",
    house: "Brass",
    guardian: "Mrs. T. Adeyemi",
    linkCode: "LNK-8K21RD",
    hasStudentLogin: false,
  },
  {
    id: "p3",
    studentId: "GHA/25/0421",
    name: "Musa Bello",
    className: "Primary 5A",
    house: "Navy",
    guardian: "Alhaji S. Bello",
    linkCode: "LNK-2M77TV",
    hasStudentLogin: true,
  },
  {
    id: "p4",
    studentId: "GHA/25/0433",
    name: "Ngozi Eze",
    className: "Primary 5A",
    house: "Emerald",
    guardian: "Mrs. P. Eze",
    linkCode: "LNK-9C05XB",
    hasStudentLogin: false,
  },
  {
    id: "p5",
    studentId: "GHA/25/0440",
    name: "Tunde Salami",
    className: "Primary 5A",
    house: "Brass",
    guardian: "Mr. K. Salami",
    linkCode: "LNK-3D64PL",
    hasStudentLogin: false,
  },
  {
    id: "p6",
    studentId: "GHA/25/0455",
    name: "Amaka Obi",
    className: "Primary 5B",
    house: "Navy",
    guardian: "Dr. C. Obi",
    linkCode: "LNK-7H38ZQ",
    hasStudentLogin: true,
  },
  {
    id: "p7",
    studentId: "GHA/25/0461",
    name: "Emeka Uche",
    className: "Primary 5B",
    house: "Emerald",
    guardian: "Mrs. R. Uche",
    linkCode: "LNK-5J19WN",
    hasStudentLogin: false,
  },
];

export const traitCategories = [
  "Punctuality",
  "Neatness",
  "Class Participation",
  "Respect for Others",
  "Attentiveness",
];

export const gradingSplit = { ca: 40, exam: 60 };

export function waecGrade(total: number) {
  if (total >= 75) return { grade: "A1", label: "Excellent" };
  if (total >= 70) return { grade: "B2", label: "Very Good" };
  if (total >= 65) return { grade: "B3", label: "Good" };
  if (total >= 60) return { grade: "C4", label: "Credit" };
  if (total >= 55) return { grade: "C5", label: "Credit" };
  if (total >= 50) return { grade: "C6", label: "Credit" };
  if (total >= 45) return { grade: "D7", label: "Pass" };
  if (total >= 40) return { grade: "E8", label: "Pass" };
  return { grade: "F9", label: "Fail" };
}

export type Homework = {
  id: string;
  title: string;
  description: string;
  className: string;
  subject: string;
  dueDate: string;
  createdAt: string;
};

export const initialHomework: Homework[] = [
  {
    id: "h1",
    title: "Fractions worksheet 3",
    description: "Complete questions 1-15 in the workbook. Show all working.",
    className: "Primary 5A",
    subject: "Mathematics",
    dueDate: "2026-09-04",
    createdAt: "2026-08-27",
  },
  {
    id: "h2",
    title: "States of matter — short essay",
    description: "Write 10 lines on how water changes state, with two examples from home.",
    className: "Primary 5A",
    subject: "Basic Science",
    dueDate: "2026-09-02",
    createdAt: "2026-08-26",
  },
];

export type HouseTotal = { house: string; points: number };

export const initialHouseTotals: HouseTotal[] = [
  { house: "Emerald", points: 428 },
  { house: "Brass", points: 391 },
  { house: "Navy", points: 366 },
  { house: "Ivory", points: 302 },
];

export const calendarEvents = [
  { id: "e1", date: "2026-09-01", title: "Second Term resumption", type: "Term" },
  { id: "e2", date: "2026-09-08", title: "Mid-term test week begins", type: "Assessment" },
  { id: "e3", date: "2026-09-15", title: "Inter-house sports heats", type: "Activity" },
  { id: "e4", date: "2026-09-22", title: "Staff moderation meeting", type: "Staff" },
  { id: "e5", date: "2026-10-01", title: "Independence Day — school closed", type: "Holiday" },
  { id: "e6", date: "2026-10-13", title: "Parents' consultation day", type: "Parents" },
];

export type NoteFile = {
  id: string;
  name: string;
  className: string;
  subject: string;
  size: string;
  uploadedAt: string;
};

export const initialNotes: NoteFile[] = [
  {
    id: "n1",
    name: "Fractions — lesson notes wk3.pdf",
    className: "Primary 5A",
    subject: "Mathematics",
    size: "412 KB",
    uploadedAt: "2026-08-26",
  },
  {
    id: "n2",
    name: "States of matter diagrams.pdf",
    className: "Primary 5A",
    subject: "Basic Science",
    size: "1.2 MB",
    uploadedAt: "2026-08-24",
  },
];

/* ---- tiny mock "role" store shared across the Teacher pages ---- */

type MockFlags = { isClassTeacher: boolean; houseSystemEnabled: boolean };

let flags: MockFlags = { isClassTeacher: true, houseSystemEnabled: true };
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function setMockFlags(next: Partial<MockFlags>) {
  flags = { ...flags, ...next };
  listeners.forEach((l) => l());
}

export function useMockFlags(): MockFlags {
  return useSyncExternalStore(
    subscribe,
    () => flags,
    () => flags,
  );
}

export function generateStudentId() {
  const n = Math.floor(500 + Math.random() * 480);
  return `GHA/26/0${n}`;
}

export function generateLinkCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i += 1) out += chars[Math.floor(Math.random() * chars.length)];
  return `LNK-${out}`;
}

export function formatDate(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}
