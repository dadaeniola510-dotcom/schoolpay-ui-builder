export const OWNER = {
  name: "Chief Adewale Okonkwo",
  school: "Bright Horizon International School",
  schoolShort: "Bright Horizon",
  location: "Lekki Phase 1, Lagos",
  plan: "Founding School",
  planStatus: "Active",
  term: "2025/2026 First Term",
  founded: 2012,
};

export const PRINCIPAL = {
  name: "Mrs. Chidinma Eze",
  since: "September 2019",
  staffId: "STF-0001",
  email: "c.eze@brighthorizon.edu.ng",
  phone: "+234 803 555 0142",
};

export type OwnerStaffMember = {
  id: string;
  name: string;
  role: "Principal" | "Teacher" | "Finance Staff" | "Admin Officer";
  subject?: string;
  status: "Active" | "Suspended";
  joined: string;
};

export const STAFF: OwnerStaffMember[] = [
  { id: "s1", name: "Mrs. Chidinma Eze", role: "Principal", status: "Active", joined: "Sep 2019" },
  { id: "s2", name: "Mr. Emeka Obasi", role: "Teacher", subject: "Mathematics", status: "Active", joined: "Jan 2021" },
  { id: "s3", name: "Miss Halima Yusuf", role: "Teacher", subject: "English Language", status: "Active", joined: "Sep 2021" },
  { id: "s4", name: "Mr. Bayo Akindele", role: "Teacher", subject: "Basic Science", status: "Active", joined: "Jan 2022" },
  { id: "s5", name: "Mrs. Ngozi Ude", role: "Teacher", subject: "Social Studies", status: "Active", joined: "Sep 2022" },
  { id: "s6", name: "Mr. Femi Alabi", role: "Teacher", subject: "ICT", status: "Suspended", joined: "Jan 2023" },
  { id: "s7", name: "Mrs. Funmilayo Adisa", role: "Finance Staff", status: "Active", joined: "Sep 2020" },
  { id: "s8", name: "Mr. Chika Nwosu", role: "Admin Officer", status: "Active", joined: "Jan 2024" },
];

export const OWNER_STATS = {
  pupils: 342,
  teachers: 24,
  staffTotal: 29,
  feeCollectionRate: 78,
  collected: 28450000,
  expected: 36500000,
  outstanding: 8050000,
  reportCardsPending: 6,
};

export const COLLECTION_BY_CLASS = [
  { className: "Primary 4", pupils: 42, collected: 3570000, expected: 3570000 },
  { className: "Primary 5", pupils: 38, collected: 2880000, expected: 3420000 },
  { className: "Primary 6", pupils: 40, collected: 3040000, expected: 3800000 },
  { className: "JSS1", pupils: 45, collected: 3630000, expected: 4950000 },
  { className: "JSS2", pupils: 41, collected: 3565000, expected: 4715000 },
  { className: "JSS3", pupils: 39, collected: 3360000, expected: 4680000 },
  { className: "SS1", pupils: 36, collected: 2520000, expected: 5040000 },
  { className: "SS2", pupils: 33, collected: 3300000, expected: 4950000 },
  { className: "SS3", pupils: 28, collected: 2880000, expected: 4480000 },
];

export const COLLECTION_BY_MONTH = [
  { month: "Apr", collected: 1450000 },
  { month: "May", collected: 1890000 },
  { month: "Jun", collected: 2320000 },
  { month: "Jul", collected: 980000 },
  { month: "Aug", collected: 5240000 },
  { month: "Sep", collected: 16570000 },
];

export const ATTENDANCE_SUMMARY = {
  presentToday: 318,
  absentToday: 24,
  staffPresent: 27,
  staffTotal: 29,
};
