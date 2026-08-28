export type PricingTier = "Free" | "Starter" | "Small" | "Medium" | "Large" | "Custom";

export type PendingSchool = {
  id: string;
  name: string;
  address: string;
  state: string;
  proprietor: string;
  pupilEstimate: number;
  cacNumber: string;
  phone: string;
  email: string;
  documents: { name: string; type: string }[];
  submittedAt: string;
};

export const pendingSchoolsSeed: PendingSchool[] = [
  {
    id: "sch-001",
    name: "Bright Future Academy",
    address: "14 Adeyemi Street, Ikeja",
    state: "Lagos",
    proprietor: "Mrs. Funmilayo Adebayo",
    pupilEstimate: 420,
    cacNumber: "RC 1849302",
    phone: "0803 214 7765",
    email: "admin@brightfutureacademy.ng",
    documents: [
      { name: "CAC Certificate.pdf", type: "PDF" },
      { name: "Proprietor ID Card.jpg", type: "Image" },
      { name: "School Photos.zip", type: "Archive" },
    ],
    submittedAt: "2025-11-02",
  },
  {
    id: "sch-002",
    name: "Zenith International School",
    address: "22 Ahmadu Bello Way, Kaduna",
    state: "Kaduna",
    proprietor: "Alhaji Musa Ibrahim",
    pupilEstimate: 680,
    cacNumber: "RC 2093841",
    phone: "0806 552 3310",
    email: "info@zenithschool.edu.ng",
    documents: [
      { name: "CAC Certificate.pdf", type: "PDF" },
      { name: "Tax Clearance.pdf", type: "PDF" },
    ],
    submittedAt: "2025-11-04",
  },
  {
    id: "sch-003",
    name: "Grace Covenant College",
    address: "5 Aba Road, Port Harcourt",
    state: "Rivers",
    proprietor: "Pastor Emeka Okonkwo",
    pupilEstimate: 310,
    cacNumber: "RC 1772210",
    phone: "0813 990 4421",
    email: "office@gracecovenantcollege.org",
    documents: [
      { name: "CAC Certificate.pdf", type: "PDF" },
      { name: "Proprietor ID Card.jpg", type: "Image" },
    ],
    submittedAt: "2025-11-06",
  },
];

export type SchoolStatus = "Active" | "Suspended" | "Provisional";
export type VerificationTier = "Verified" | "Under Review" | "Unverified";

export type School = {
  id: string;
  name: string;
  status: SchoolStatus;
  tier: PricingTier;
  verification: VerificationTier;
  pupils: number;
  revenue: number;
};

export const schoolsSeed: School[] = [
  { id: "s1", name: "Bright Future Academy", status: "Active", tier: "Starter", verification: "Verified", pupils: 420, revenue: 1260000 },
  { id: "s2", name: "Heritage Model School", status: "Active", tier: "Medium", verification: "Verified", pupils: 890, revenue: 3120000 },
  { id: "s3", name: "St. Augustine's College", status: "Active", tier: "Large", verification: "Verified", pupils: 1450, revenue: 6890000 },
  { id: "s4", name: "Rainbow Kiddies Nursery", status: "Suspended", tier: "Free", verification: "Under Review", pupils: 85, revenue: 0 },
  { id: "s5", name: "Unity Comprehensive High", status: "Active", tier: "Small", verification: "Verified", pupils: 260, revenue: 980000 },
  { id: "s6", name: "Trinity Model Academy", status: "Provisional", tier: "Starter", verification: "Under Review", pupils: 190, revenue: 410000 },
  { id: "s7", name: "Kings & Queens College", status: "Active", tier: "Custom", verification: "Verified", pupils: 2100, revenue: 11250000 },
];

export const revenueByMonth = [
  { month: "Jun", revenue: 5200000 },
  { month: "Jul", revenue: 6100000 },
  { month: "Aug", revenue: 5800000 },
  { month: "Sep", revenue: 7300000 },
  { month: "Oct", revenue: 8100000 },
  { month: "Nov", revenue: 9400000 },
];

export type ActivityItem = {
  id: string;
  text: string;
  time: string;
};

export const recentActivitySeed: ActivityItem[] = [
  { id: "a1", text: "Kings & Queens College upgraded to Custom tier", time: "12 minutes ago" },
  { id: "a2", text: "Trinity Model Academy approved provisionally", time: "1 hour ago" },
  { id: "a3", text: "Manual payment confirmed for Unity Comprehensive High", time: "3 hours ago" },
  { id: "a4", text: "Rainbow Kiddies Nursery suspended for non-payment", time: "Yesterday" },
  { id: "a5", text: "New school submission: Grace Covenant College", time: "2 days ago" },
];

export type PendingPayment = {
  id: string;
  school: string;
  plan: PricingTier;
  amount: number;
  reference: string;
  bank: string;
  date: string;
  proof: string;
};

export const pendingPaymentsSeed: PendingPayment[] = [
  { id: "p1", school: "Zenith International School", plan: "Medium", amount: 185000, reference: "TRF-8823910", bank: "GTBank", date: "2025-11-10", proof: "proof_zenith_nov.jpg" },
  { id: "p2", school: "Grace Covenant College", plan: "Starter", amount: 65000, reference: "TRF-8823944", bank: "Access Bank", date: "2025-11-11", proof: "proof_gcc_nov.pdf" },
  { id: "p3", school: "St. Augustine's College", plan: "Large", amount: 320000, reference: "TRF-8824012", bank: "Zenith Bank", date: "2025-11-12", proof: "proof_sac_nov.jpg" },
];

export type ConfirmedPayment = PendingPayment & { confirmedAt: string };

export const confirmedTodaySeed: ConfirmedPayment[] = [
  { id: "c1", school: "Heritage Model School", plan: "Medium", amount: 185000, reference: "TRF-8821200", bank: "UBA", date: "2025-11-09", proof: "proof_heritage_nov.jpg", confirmedAt: "9:14 AM" },
];

export type AuditEntry = {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  target: string;
  ip: string;
};

export const auditLogSeed: AuditEntry[] = [
  { id: "l1", timestamp: "2025-11-12 09:14", actor: "Tolu Adigun", role: "Platform Admin", action: "Confirmed manual payment", target: "Heritage Model School", ip: "105.112.34.20" },
  { id: "l2", timestamp: "2025-11-12 08:40", actor: "Tolu Adigun", role: "Platform Admin", action: "Approved provisionally", target: "Trinity Model Academy", ip: "105.112.34.20" },
  { id: "l3", timestamp: "2025-11-11 17:02", actor: "Chidinma Eze", role: "Platform Admin", action: "Suspended school", target: "Rainbow Kiddies Nursery", ip: "197.210.55.9" },
  { id: "l4", timestamp: "2025-11-11 14:28", actor: "System", role: "System", action: "Auto-flagged overdue subscription", target: "Rainbow Kiddies Nursery", ip: "—" },
  { id: "l5", timestamp: "2025-11-10 11:05", actor: "Chidinma Eze", role: "Platform Admin", action: "Rejected application", target: "Sunrise Group of Schools", ip: "197.210.55.9" },
  { id: "l6", timestamp: "2025-11-09 09:52", actor: "Tolu Adigun", role: "Platform Admin", action: "Approved school", target: "Kings & Queens College", ip: "105.112.34.20" },
];

export type LibraryFile = {
  id: string;
  name: string;
  category: "Notes" | "Past Questions";
  subject: string;
  class: string;
  size: string;
  uploadedBy: string;
};

export const libraryFilesSeed: LibraryFile[] = [
  { id: "f1", name: "JSS2 Basic Science - Term 1 Notes.pdf", category: "Notes", subject: "Basic Science", class: "JSS2", size: "1.2 MB", uploadedBy: "Mr. Ibrahim Sule" },
  { id: "f2", name: "SS1 Mathematics Past Questions 2023.pdf", category: "Past Questions", subject: "Mathematics", class: "SS1", size: "820 KB", uploadedBy: "Mrs. Ngozi Obi" },
  { id: "f3", name: "Primary 4 English Grammar Notes.docx", category: "Notes", subject: "English Language", class: "Primary 4", size: "540 KB", uploadedBy: "Miss Blessing Ade" },
  { id: "f4", name: "SS3 Chemistry WAEC Past Questions.pdf", category: "Past Questions", subject: "Chemistry", class: "SS3", size: "2.1 MB", uploadedBy: "Mr. Emeka Umeh" },
  { id: "f5", name: "JSS3 Civic Education Notes.pdf", category: "Notes", subject: "Civic Education", class: "JSS3", size: "980 KB", uploadedBy: "Mrs. Halima Bello" },
];

export type HomepageSection = {
  id: string;
  label: string;
  enabled: boolean;
};

export const homepageSectionsSeed: HomepageSection[] = [
  { id: "hero", label: "Hero" },
  { id: "about", label: "About the school" },
  { id: "admissions", label: "Admissions" },
  { id: "fees", label: "Fees summary" },
  { id: "gallery", label: "Gallery" },
  { id: "staff", label: "Staff" },
  { id: "news", label: "News & Events" },
  { id: "contact", label: "Contact" },
  { id: "footer", label: "Footer" },
].map((s) => ({ ...s, enabled: s.id !== "fees" }));
