// UI-only mock data for the Parent dashboard. No backend, no persistence.

export type FeeLine = {
  id: string;
  label: string;
  term: string;
  amount: number;
  status: "Outstanding" | "Paid" | "Partly paid";
  optional?: boolean;
  selected?: boolean;
};

export type PaymentRecord = {
  id: string;
  reference: string;
  date: string;
  amount: number;
  method: "Card" | "Bank transfer" | "USSD" | "Cash";
  status: "Successful" | "Pending" | "Failed";
  description: string;
};

/** A parent-submitted manual payment and its finance-approval status. */
export type DeclarationSummary = {
  id: string;
  amount: number;
  date: string;
  method: string;
  reference: string;
  status: "Pending" | "Approved" | "Rejected" | "Needs clarification";
  note?: string | null;
};

export type AttendanceDay = {
  date: string;
  status: "Present" | "Absent" | "Late" | "Excused";
  note?: string;
};

export type Assignment = {
  id: string;
  subject: string;
  title: string;
  due: string;
  status: "Submitted" | "Pending" | "Graded" | "Overdue";
  score?: string;
  detail?: string;
  questions?: string;
};

export type CalendarEvent = {
  id: string;
  title: string;
  date: string;
  time: string;
  location: string;
  kind: "Academic" | "Holiday" | "Sport" | "Meeting";
};

export type SubjectResult = {
  subject: string;
  ca: number;
  exam: number;
  total: number;
  grade: "A1" | "B2" | "B3" | "C4" | "C5" | "C6" | "D7" | "E8" | "F9";
  remark: string;
  stars: number;
};

export type ReportCard = {
  id: string;
  term: string;
  session: string;
  published: string;
  position: string;
  average: number;
  attendance: { present: number; total: number };
  subjects: SubjectResult[];
  teacherComment: string;
  principalComment: string;
};

export type Installment = {
  id: string;
  due: string;
  amount: number;
  status: "Paid" | "Upcoming" | "Due soon";
};

export type Child = {
  id: string;
  schoolId?: string;
  name: string;
  initials: string;
  studentId: string;
  className: string;
  school: string;
  houseSystemEnabled: boolean;
  house?: { name: string; colorToken: string; points: number; rank: number };
  fees: {
    termTotal: number;
    paid: number;
    feeCredit?: number;
    minimumPaymentPercent: number;
    dueDate: string;
    breakdown: FeeLine[];
    termLabel?: string;
  };
  payments: PaymentRecord[];
  declarations?: DeclarationSummary[];
  attendance: AttendanceDay[];
  /** School days this term (Mon–Fri, minus public holidays) and how many the child attended. */
  attendanceTerm?: { present: number; total: number; label: string };
  assignments: Assignment[];
  events: CalendarEvent[];
  reportCards: ReportCard[];
  plan?: {
    active: boolean;
    frequency: "Weekly" | "Biweekly" | "Monthly";
    perInstallment: number;
    installments: Installment[];
  };
};

export const houseLeaderboard = [
  { name: "Kano House", points: 1840, rank: 1 },
  { name: "Zaria House", points: 1712, rank: 2 },
  { name: "Benin House", points: 1655, rank: 3 },
  { name: "Oyo House", points: 1498, rank: 4 },
];

const naijaSubjects = (seed: number): SubjectResult[] => [
  {
    subject: "Mathematics",
    ca: 32 + seed,
    exam: 51,
    total: 83 + seed,
    grade: "A1",
    remark: "Excellent",
    stars: 5,
  },
  {
    subject: "English Language",
    ca: 28,
    exam: 46,
    total: 74,
    grade: "B2",
    remark: "Very good",
    stars: 4,
  },
  {
    subject: "Basic Science",
    ca: 30,
    exam: 48,
    total: 78,
    grade: "B2",
    remark: "Very good",
    stars: 4,
  },
  {
    subject: "Civic Education",
    ca: 26,
    exam: 42,
    total: 68,
    grade: "C4",
    remark: "Good",
    stars: 3,
  },
  {
    subject: "Yoruba",
    ca: 24,
    exam: 41,
    total: 65,
    grade: "C5",
    remark: "Fair",
    stars: 3,
  },
];

export const children: Child[] = [
  {
    id: "amara",
    name: "Amara Okonkwo",
    initials: "AO",
    studentId: "SPL-2026-004518",
    className: "JSS 2 — Gold",
    school: "Cornerstone Model College, Lekki",
    houseSystemEnabled: true,
    house: { name: "Kano House", colorToken: "brass", points: 1840, rank: 1 },
    fees: {
      termTotal: 285000,
      paid: 120000,
      minimumPaymentPercent: 30,
      dueDate: "12 September 2026",
      breakdown: [
        { id: "f1", label: "Tuition", term: "First Term 2026/27", amount: 180000, status: "Partly paid" },
        { id: "f2", label: "Boarding & feeding", term: "First Term 2026/27", amount: 60000, status: "Outstanding" },
        { id: "f3", label: "Books & stationery", term: "First Term 2026/27", amount: 22000, status: "Paid" },
        { id: "f4", label: "Uniform & sportswear", term: "First Term 2026/27", amount: 15000, status: "Paid" },
        { id: "f5", label: "Examination levy", term: "First Term 2026/27", amount: 8000, status: "Outstanding" },
      ],
    },
    payments: [
      {
        id: "p1",
        reference: "SPL-RCP-8841207",
        date: "14 August 2026",
        amount: 85000,
        method: "Card",
        status: "Successful",
        description: "Part payment — tuition",
      },
      {
        id: "p2",
        reference: "SPL-RCP-8790155",
        date: "02 August 2026",
        amount: 22000,
        method: "Bank transfer",
        status: "Successful",
        description: "Books & stationery",
      },
      {
        id: "p3",
        reference: "SPL-RCP-8712004",
        date: "28 July 2026",
        amount: 13000,
        method: "USSD",
        status: "Successful",
        description: "Uniform & sportswear",
      },
    ],
    attendance: [
      { date: "28 August 2026", status: "Present" },
      { date: "27 August 2026", status: "Present" },
      { date: "26 August 2026", status: "Late", note: "Arrived 8:22am" },
      { date: "25 August 2026", status: "Present" },
      { date: "24 August 2026", status: "Absent", note: "Reported unwell" },
      { date: "21 August 2026", status: "Present" },
      { date: "20 August 2026", status: "Excused", note: "Medical appointment" },
      { date: "19 August 2026", status: "Present" },
    ],
    assignments: [
      {
        id: "a1",
        subject: "Mathematics",
        title: "Simultaneous equations — worksheet 4",
        due: "01 September 2026",
        status: "Pending",
      },
      {
        id: "a2",
        subject: "English Language",
        title: "Comprehension essay: A Day at the Market",
        due: "30 August 2026",
        status: "Submitted",
      },
      {
        id: "a3",
        subject: "Basic Science",
        title: "Water cycle diagram & labels",
        due: "26 August 2026",
        status: "Graded",
        score: "18/20",
      },
      {
        id: "a4",
        subject: "Civic Education",
        title: "Rights and duties of a citizen",
        due: "22 August 2026",
        status: "Overdue",
      },
    ],
    events: [
      {
        id: "e1",
        title: "Mid-term parents' evening",
        date: "10 September 2026",
        time: "4:00pm",
        location: "Main hall",
        kind: "Meeting",
      },
      {
        id: "e2",
        title: "Inter-house sports heats",
        date: "18 September 2026",
        time: "9:00am",
        location: "School field",
        kind: "Sport",
      },
      {
        id: "e3",
        title: "First term examinations begin",
        date: "02 November 2026",
        time: "8:30am",
        location: "Exam halls",
        kind: "Academic",
      },
      {
        id: "e4",
        title: "Independence Day holiday",
        date: "01 October 2026",
        time: "All day",
        location: "No school",
        kind: "Holiday",
      },
    ],
    reportCards: [
      {
        id: "r1",
        term: "Third Term",
        session: "2025/2026",
        published: "22 July 2026",
        position: "4th of 38",
        average: 73.6,
        attendance: { present: 118, total: 124 },
        subjects: naijaSubjects(0),
        teacherComment:
          "Amara is diligent and asks thoughtful questions. Sustained effort in Yoruba will lift her overall average next term.",
        principalComment:
          "A commendable result. We look forward to seeing her take on more leadership in class activities.",
      },
      {
        id: "r2",
        term: "Second Term",
        session: "2025/2026",
        published: "03 April 2026",
        position: "6th of 38",
        average: 70.2,
        attendance: { present: 112, total: 120 },
        subjects: naijaSubjects(-2),
        teacherComment: "Steady improvement in Mathematics. Encourage more reading at home.",
        principalComment: "Good progress. Keep it up.",
      },
    ],
    plan: {
      active: true,
      frequency: "Monthly",
      perInstallment: 47500,
      installments: [
        { id: "i1", due: "05 July 2026", amount: 47500, status: "Paid" },
        { id: "i2", due: "05 August 2026", amount: 47500, status: "Paid" },
        { id: "i3", due: "05 September 2026", amount: 47500, status: "Paid" },
        { id: "i4", due: "05 October 2026", amount: 47500, status: "Due soon" },
        { id: "i5", due: "05 November 2026", amount: 47500, status: "Upcoming" },
        { id: "i6", due: "05 December 2026", amount: 47500, status: "Upcoming" },
      ],
    },
  },
  {
    id: "tunde",
    name: "Tunde Okonkwo",
    initials: "TO",
    studentId: "SPL-2026-004519",
    className: "Primary 4 — Blue",
    school: "Cornerstone Model College, Lekki",
    houseSystemEnabled: false,
    fees: {
      termTotal: 165000,
      paid: 165000,
      minimumPaymentPercent: 25,
      dueDate: "12 September 2026",
      breakdown: [
        { id: "f1", label: "Tuition", term: "First Term 2026/27", amount: 120000, status: "Paid" },
        { id: "f2", label: "Books & stationery", term: "First Term 2026/27", amount: 18000, status: "Paid" },
        { id: "f3", label: "Lunch programme", term: "First Term 2026/27", amount: 20000, status: "Paid" },
        { id: "f4", label: "Examination levy", term: "First Term 2026/27", amount: 7000, status: "Paid" },
      ],
    },
    payments: [
      {
        id: "p1",
        reference: "SPL-RCP-8801442",
        date: "09 August 2026",
        amount: 165000,
        method: "Bank transfer",
        status: "Successful",
        description: "Full term fees",
      },
    ],
    attendance: [
      { date: "28 August 2026", status: "Present" },
      { date: "27 August 2026", status: "Present" },
      { date: "26 August 2026", status: "Present" },
      { date: "25 August 2026", status: "Present" },
      { date: "24 August 2026", status: "Present" },
    ],
    assignments: [],
    events: [
      {
        id: "e1",
        title: "Primary reading fair",
        date: "12 September 2026",
        time: "10:00am",
        location: "Library",
        kind: "Academic",
      },
      {
        id: "e2",
        title: "Independence Day holiday",
        date: "01 October 2026",
        time: "All day",
        location: "No school",
        kind: "Holiday",
      },
    ],
    reportCards: [],
    plan: { active: false, frequency: "Monthly", perInstallment: 0, installments: [] },
  },
];

export const savingsGoal = {
  label: "Next term — Second Term 2026/27",
  target: 285000,
  saved: 0,
  reminderDay: "25th of each month",
  suggested: 71250,
};

export const formatNaira = (value: number) =>
  `₦${Math.round(value).toLocaleString("en-NG")}`;
