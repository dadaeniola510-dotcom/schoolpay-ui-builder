export const SCHOOL = {
  name: "Bright Horizon International School",
  principal: "Mrs. Adaora Nwosu",
  term: "2025/2026 First Term",
};

export const CLASSES = [
  "Primary 4",
  "Primary 5",
  "Primary 6",
  "JSS1",
  "JSS2",
  "JSS3",
  "SS1",
  "SS2",
  "SS3",
];

export type PaymentPlanStatus =
  | "Full payment"
  | "Instalments — on track"
  | "Instalments — behind"
  | "No plan";

export type Pupil = {
  id: string;
  studentId: string;
  name: string;
  className: string;
  feeTotal: number;
  paid: number;
  planStatus: PaymentPlanStatus;
};

export const PUPILS: Pupil[] = [
  { id: "p1", studentId: "SPL-2201", name: "Chiamaka Okafor", className: "Primary 4", feeTotal: 85000, paid: 85000, planStatus: "Full payment" },
  { id: "p2", studentId: "SPL-2202", name: "Tunde Bakare", className: "Primary 4", feeTotal: 85000, paid: 40000, planStatus: "Instalments — on track" },
  { id: "p3", studentId: "SPL-2203", name: "Zainab Suleiman", className: "Primary 5", feeTotal: 90000, paid: 0, planStatus: "No plan" },
  { id: "p4", studentId: "SPL-2204", name: "Ifeoma Nwachukwu", className: "Primary 5", feeTotal: 90000, paid: 90000, planStatus: "Full payment" },
  { id: "p5", studentId: "SPL-2205", name: "Emeka Obi", className: "Primary 6", feeTotal: 95000, paid: 30000, planStatus: "Instalments — behind" },
  { id: "p6", studentId: "SPL-2206", name: "Aisha Mohammed", className: "Primary 6", feeTotal: 95000, paid: 95000, planStatus: "Full payment" },
  { id: "p7", studentId: "SPL-2207", name: "Oluwaseun Adeyemi", className: "JSS1", feeTotal: 110000, paid: 60000, planStatus: "Instalments — on track" },
  { id: "p8", studentId: "SPL-2208", name: "Blessing Eze", className: "JSS1", feeTotal: 110000, paid: 0, planStatus: "No plan" },
  { id: "p9", studentId: "SPL-2209", name: "Kelechi Umeh", className: "JSS2", feeTotal: 115000, paid: 115000, planStatus: "Full payment" },
  { id: "p10", studentId: "SPL-2210", name: "Fatima Yusuf", className: "JSS2", feeTotal: 115000, paid: 20000, planStatus: "Instalments — behind" },
  { id: "p11", studentId: "SPL-2211", name: "Chukwuemeka Duru", className: "JSS3", feeTotal: 120000, paid: 20000, planStatus: "Instalments — on track" },
  { id: "p12", studentId: "SPL-2212", name: "Halima Bello", className: "JSS3", feeTotal: 120000, paid: 120000, planStatus: "Full payment" },
  { id: "p13", studentId: "SPL-2213", name: "Segun Ogunleye", className: "SS1", feeTotal: 140000, paid: 0, planStatus: "No plan" },
  { id: "p14", studentId: "SPL-2214", name: "Ngozi Chukwu", className: "SS1", feeTotal: 140000, paid: 100000, planStatus: "Instalments — on track" },
  { id: "p15", studentId: "SPL-2215", name: "Ibrahim Sani", className: "SS2", feeTotal: 150000, paid: 150000, planStatus: "Full payment" },
  { id: "p16", studentId: "SPL-2216", name: "Adaeze Nnamdi", className: "SS2", feeTotal: 150000, paid: 30000, planStatus: "Instalments — behind" },
  { id: "p17", studentId: "SPL-2217", name: "Yusuf Garba", className: "SS3", feeTotal: 160000, paid: 160000, planStatus: "Full payment" },
  { id: "p18", studentId: "SPL-2218", name: "Grace Effiong", className: "SS3", feeTotal: 160000, paid: 80000, planStatus: "Instalments — on track" },
];

export function outstanding(p: Pupil) {
  return p.feeTotal - p.paid;
}

export type Teacher = {
  id: string;
  name: string;
  email: string;
  assignments: { className: string; subject: string; classTeacher: boolean }[];
};

export const ACTIVE_TEACHERS: Teacher[] = [
  {
    id: "t1",
    name: "Mr. Ibrahim Lawal",
    email: "i.lawal@brighthorizon.ng",
    assignments: [
      { className: "JSS1", subject: "Mathematics", classTeacher: true },
      { className: "JSS2", subject: "Mathematics", classTeacher: false },
    ],
  },
  {
    id: "t2",
    name: "Mrs. Comfort Etim",
    email: "c.etim@brighthorizon.ng",
    assignments: [{ className: "Primary 4", subject: "English Studies", classTeacher: true }],
  },
  {
    id: "t3",
    name: "Mr. Uche Igwe",
    email: "u.igwe@brighthorizon.ng",
    assignments: [
      { className: "SS1", subject: "Biology", classTeacher: false },
      { className: "SS2", subject: "Biology", classTeacher: true },
    ],
  },
];

export type PendingTeacher = { id: string; name: string; email: string; requestedAt: string };

export const PENDING_TEACHERS: PendingTeacher[] = [
  { id: "pt1", name: "Miss Rita Obasi", email: "r.obasi@gmail.com", requestedAt: "2025-11-04" },
  { id: "pt2", name: "Mr. Danladi Musa", email: "d.musa@yahoo.com", requestedAt: "2025-11-05" },
];

export type FinanceStaff = { id: string; name: string; email: string; staffId: string };

export const ACTIVE_FINANCE_STAFF: FinanceStaff[] = [
  { id: "f1", name: "Mrs. Funmilayo Adisa", email: "f.adisa@brighthorizon.ng", staffId: "STF-0042" },
];

export const PENDING_FINANCE_STAFF: PendingTeacher[] = [
  { id: "pf1", name: "Mr. Simeon Okoro", email: "s.okoro@gmail.com", requestedAt: "2025-11-03" },
];

export type FeeLineItem = { id: string; label: string; amount: number };

export type FeeStructure = {
  id: string;
  className: string;
  term: string;
  items: FeeLineItem[];
  partialAllowed: boolean;
  minPercent: number;
};

export const FEE_STRUCTURES: FeeStructure[] = [
  {
    id: "fs1",
    className: "JSS1",
    term: "2025/2026 First Term",
    items: [
      { id: "i1", label: "Tuition", amount: 80000 },
      { id: "i2", label: "Development levy", amount: 15000 },
      { id: "i3", label: "Books", amount: 10000 },
      { id: "i4", label: "Exam fee", amount: 5000 },
    ],
    partialAllowed: true,
    minPercent: 50,
  },
  {
    id: "fs2",
    className: "Primary 4",
    term: "2025/2026 First Term",
    items: [
      { id: "i5", label: "Tuition", amount: 65000 },
      { id: "i6", label: "Development levy", amount: 12000 },
      { id: "i7", label: "Books", amount: 8000 },
    ],
    partialAllowed: false,
    minPercent: 0,
  },
];

export type FeeOverrideRequest = {
  id: string;
  pupil: string;
  className: string;
  requestedBy: string;
  currentFee: number;
  requestedFee: number;
  reason: string;
  status: "Pending" | "Approved" | "Declined";
  decisionReason?: string;
};

export const FEE_OVERRIDE_REQUESTS: FeeOverrideRequest[] = [
  {
    id: "or1",
    pupil: "Emeka Obi",
    className: "Primary 6",
    requestedBy: "Mrs. Funmilayo Adisa",
    currentFee: 95000,
    requestedFee: 65000,
    reason: "Sibling discount not yet applied; father is a widower with three children in school.",
    status: "Pending",
  },
  {
    id: "or2",
    pupil: "Blessing Eze",
    className: "JSS1",
    requestedBy: "Mrs. Funmilayo Adisa",
    currentFee: 110000,
    requestedFee: 90000,
    reason: "Staff ward discount — mother is a cleaner on staff.",
    status: "Pending",
  },
  {
    id: "or3",
    pupil: "Halima Bello",
    className: "JSS3",
    requestedBy: "Mrs. Funmilayo Adisa",
    currentFee: 120000,
    requestedFee: 100000,
    reason: "Late enrolment, missed first month of term.",
    status: "Approved",
  },
  {
    id: "or4",
    pupil: "Yusuf Garba",
    className: "SS3",
    requestedBy: "Mrs. Funmilayo Adisa",
    currentFee: 160000,
    requestedFee: 100000,
    reason: "Requested waiver with no supporting reason.",
    status: "Declined",
    decisionReason: "No documentation provided to support the waiver request.",
  },
];

export type CalendarEvent = {
  id: string;
  title: string;
  type: "Holiday" | "Exam" | "Meeting" | "Event" | "Deadline";
  start: string;
  end: string;
  description: string;
};

export const CALENDAR_EVENTS: CalendarEvent[] = [
  { id: "ce1", title: "Mid-term Break", type: "Holiday", start: "2025-11-10", end: "2025-11-14", description: "School closed for mid-term break." },
  { id: "ce2", title: "First Term Examinations", type: "Exam", start: "2025-12-01", end: "2025-12-10", description: "End-of-term examinations for all classes." },
  { id: "ce3", title: "PTA General Meeting", type: "Meeting", start: "2025-11-22", end: "2025-11-22", description: "Termly meeting with the Parent-Teacher Association." },
  { id: "ce4", title: "Inter-house Sports", type: "Event", start: "2025-11-29", end: "2025-11-29", description: "Annual inter-house sports competition." },
  { id: "ce5", title: "Fee Payment Deadline", type: "Deadline", start: "2025-11-15", end: "2025-11-15", description: "Deadline for First Term fee balance payment." },
];

export type SubjectScore = { subject: string; ca: number; exam: number };

export type ReportCard = {
  id: string;
  pupil: string;
  className: string;
  term: string;
  teacher: string;
  scores: SubjectScore[];
  principalComment: string;
  published: boolean;
};

export const REPORT_CARDS: ReportCard[] = [
  {
    id: "rc1",
    pupil: "Chiamaka Okafor",
    className: "Primary 4",
    term: "2025/2026 First Term",
    teacher: "Mrs. Comfort Etim",
    scores: [
      { subject: "English Studies", ca: 35, exam: 55 },
      { subject: "Mathematics", ca: 32, exam: 50 },
      { subject: "Basic Science", ca: 30, exam: 48 },
    ],
    principalComment: "",
    published: false,
  },
  {
    id: "rc2",
    pupil: "Oluwaseun Adeyemi",
    className: "JSS1",
    term: "2025/2026 First Term",
    teacher: "Mr. Ibrahim Lawal",
    scores: [
      { subject: "Mathematics", ca: 28, exam: 45 },
      { subject: "English Studies", ca: 30, exam: 40 },
      { subject: "Basic Technology", ca: 33, exam: 52 },
    ],
    principalComment: "",
    published: false,
  },
  {
    id: "rc3",
    pupil: "Ibrahim Sani",
    className: "SS2",
    term: "2025/2026 First Term",
    teacher: "Mr. Uche Igwe",
    scores: [
      { subject: "Biology", ca: 38, exam: 58 },
      { subject: "Chemistry", ca: 34, exam: 50 },
      { subject: "Physics", ca: 30, exam: 45 },
    ],
    principalComment: "A consistent and hardworking student. Keep it up.",
    published: true,
  },
];

export function gradeFor(total: number) {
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

export type House = { id: string; name: string; color: string; points: number };

export const HOUSES_SEED: House[] = [
  { id: "h1", name: "Falcon", color: "#B3352B", points: 1240 },
  { id: "h2", name: "Eagle", color: "#2E4A7D", points: 1185 },
  { id: "h3", name: "Phoenix", color: "#2F6B4F", points: 1310 },
  { id: "h4", name: "Griffin", color: "#C08A2E", points: 990 },
];

export const NEEDS_ATTENTION = [
  { id: "n1", label: "3 fee override requests awaiting your decision", to: "/principal/fee-overrides" },
  { id: "n2", label: "2 teacher accounts awaiting approval", to: "/principal/teachers" },
  { id: "n3", label: "1 finance staff account awaiting approval", to: "/principal/finance-staff" },
  { id: "n4", label: "2 report cards in draft, ready for your review", to: "/principal/report-cards" },
];
