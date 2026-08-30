// Mock data only — no queries, no persistence. UI pass.

export type PendingSchool = {
  id: string;
  name: string;
  submitted: string;
  status: "New" | "Call scheduled" | "Docs incomplete";
  owner: string;
  email: string;
  phone: string;
  state: string;
  lga: string;
  pupils: number;
  docs: { label: string; ref: string }[];
};

export const pendingSchools: PendingSchool[] = [
  {
    id: "SCH-2041",
    name: "Bright Horizon Academy",
    submitted: "24 Aug 2026",
    status: "New",
    owner: "Mrs. Adaeze Nwosu",
    email: "admin@brighthorizon.ng",
    phone: "+234 803 114 2290",
    state: "Lagos",
    lga: "Ikeja",
    pupils: 412,
    docs: [
      { label: "CAC Certificate", ref: "CAC/RC-1183294" },
      { label: "State MOE Approval", ref: "LSMOE/2024/0871" },
    ],
  },
  {
    id: "SCH-2042",
    name: "Grace Foundation School",
    submitted: "23 Aug 2026",
    status: "Call scheduled",
    owner: "Mr. Emeka Obi",
    email: "office@gracefoundation.edu.ng",
    phone: "+234 706 552 0033",
    state: "Enugu",
    lga: "Nsukka",
    pupils: 268,
    docs: [
      { label: "CAC Certificate", ref: "CAC/RC-9920117" },
      { label: "State MOE Approval", ref: "ENMOE/2023/0442" },
    ],
  },
  {
    id: "SCH-2043",
    name: "Northgate Model College",
    submitted: "21 Aug 2026",
    status: "Docs incomplete",
    owner: "Hajiya Fatima Bello",
    email: "registrar@northgate.sch.ng",
    phone: "+234 811 903 7781",
    state: "Kaduna",
    lga: "Chikun",
    pupils: 730,
    docs: [{ label: "CAC Certificate", ref: "CAC/RC-4410092" }],
  },
  {
    id: "SCH-2044",
    name: "Riverbend Primary",
    submitted: "19 Aug 2026",
    status: "New",
    owner: "Mr. Tunde Ajayi",
    email: "hello@riverbend.ng",
    phone: "+234 909 220 8814",
    state: "Oyo",
    lga: "Ibadan North",
    pupils: 155,
    docs: [
      { label: "CAC Certificate", ref: "CAC/RC-7712330" },
      { label: "State MOE Approval", ref: "OYMOE/2025/0119" },
    ],
  },
];

export type SchoolRow = {
  id: string;
  name: string;
  status: "Active" | "Suspended" | "Trial";
  tier: "Verified" | "Provisional" | "Unverified";
  pupils: number;
  revenue: number;
};

export const allSchools: SchoolRow[] = [
  { id: "SCH-1001", name: "Cornerstone International", status: "Active", tier: "Verified", pupils: 1284, revenue: 8420000 },
  { id: "SCH-1002", name: "Palm Grove Schools", status: "Active", tier: "Verified", pupils: 642, revenue: 3915000 },
  { id: "SCH-1003", name: "Zion Heights Academy", status: "Trial", tier: "Provisional", pupils: 198, revenue: 0 },
  { id: "SCH-1004", name: "Sunrise Montessori", status: "Active", tier: "Provisional", pupils: 311, revenue: 1240500 },
  { id: "SCH-1005", name: "Kings Court College", status: "Suspended", tier: "Unverified", pupils: 87, revenue: 96000 },
  { id: "SCH-1006", name: "Emerald Field School", status: "Active", tier: "Verified", pupils: 954, revenue: 6102300 },
  { id: "SCH-1007", name: "Harmony Day School", status: "Trial", tier: "Unverified", pupils: 42, revenue: 0 },
];

export const auditLog = [
  { ts: "28 Aug 2026 · 14:02", actor: "s.okafor@schoolpay", action: "School approved", details: "Palm Grove Schools → tier Standard" },
  { ts: "28 Aug 2026 · 11:47", actor: "system", action: "Payment confirmed", details: "INV-88213 · ₦145,000" },
  { ts: "27 Aug 2026 · 17:20", actor: "a.balogun@schoolpay", action: "School suspended", details: "Kings Court College · non-payment" },
  { ts: "27 Aug 2026 · 09:05", actor: "s.okafor@schoolpay", action: "Staff account created", details: "t.eze@schoolpay · Admin" },
  { ts: "26 Aug 2026 · 16:31", actor: "a.balogun@schoolpay", action: "School rejected", details: "Bluewater Prep · documents unverifiable" },
  { ts: "26 Aug 2026 · 08:12", actor: "system", action: "Trial started", details: "Harmony Day School · 30 days" },
];

export const auditActions = ["All actions", "School approved", "School rejected", "School suspended", "Payment confirmed", "Staff account created", "Trial started"];

export const libraryFiles = {
  notes: [
    { title: "JSS2 Basic Science — Term 1 Notes", subject: "Basic Science", date: "18 Aug 2026", type: "PDF" },
    { title: "Primary 5 Mathematics Workbook", subject: "Mathematics", date: "14 Aug 2026", type: "DOCX" },
    { title: "SS1 Government — Constitution", subject: "Government", date: "09 Aug 2026", type: "PDF" },
    { title: "Primary 3 English Comprehension", subject: "English", date: "02 Aug 2026", type: "PDF" },
  ],
  past: [
    { title: "WAEC Mathematics 2025 Paper 2", subject: "Mathematics", date: "20 Aug 2026", type: "PDF" },
    { title: "NECO Biology 2024 Objective", subject: "Biology", date: "11 Aug 2026", type: "PDF" },
    { title: "Common Entrance 2025 — Full Set", subject: "General", date: "05 Aug 2026", type: "ZIP" },
  ],
};

export const subjects = ["Mathematics", "English", "Basic Science", "Biology", "Government", "General"];

export const homepageSections = ["Hero", "About", "Why Choose Us", "Gallery", "Contact"];

export type PaymentRow = {
  id: string;
  school: string;
  amount: number;
  submitted: string;
  ref: string;
};

export const pendingPayments: PaymentRow[] = [
  { id: "INV-88240", school: "Cornerstone International", amount: 450000, submitted: "27 Aug 2026", ref: "TRF/9920/AC" },
  { id: "INV-88241", school: "Sunrise Montessori", amount: 145000, submitted: "26 Aug 2026", ref: "TRF/4471/ZE" },
  { id: "INV-88242", school: "Emerald Field School", amount: 320000, submitted: "25 Aug 2026", ref: "TRF/1180/KD" },
];

export const confirmedPayments: PaymentRow[] = [
  { id: "INV-88213", school: "Palm Grove Schools", amount: 145000, submitted: "22 Aug 2026", ref: "TRF/3390/LA" },
];

export type StaffAccount = {
  id: string;
  name: string;
  email: string;
  role: "Admin" | "Super Admin";
  added: string;
};

export const staffAccounts: StaffAccount[] = [
  { id: "STF-01", name: "Sade Okafor", email: "s.okafor@schoolpay", role: "Super Admin", added: "04 Jan 2026" },
  { id: "STF-02", name: "Ahmed Balogun", email: "a.balogun@schoolpay", role: "Admin", added: "19 Feb 2026" },
  { id: "STF-03", name: "Tochi Eze", email: "t.eze@schoolpay", role: "Admin", added: "27 Aug 2026" },
];

export const naira = (n: number) => "₦" + n.toLocaleString("en-NG");
