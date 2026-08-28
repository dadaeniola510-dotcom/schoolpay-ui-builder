export type PaymentStatus = "Paid" | "Part-paid" | "Owing";

export type Pupil = {
  id: string;
  studentId: string;
  name: string;
  className: string;
  feeTotal: number;
  paid: number;
  lastPaymentDate: string | null;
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

export const CURRENT_TERM = "2025/2026 First Term";

export const PUPILS: Pupil[] = [
  { id: "p1", studentId: "SPL-2201", name: "Chiamaka Okafor", className: "Primary 4", feeTotal: 85000, paid: 85000, lastPaymentDate: "2025-09-12" },
  { id: "p2", studentId: "SPL-2202", name: "Tunde Bakare", className: "Primary 4", feeTotal: 85000, paid: 40000, lastPaymentDate: "2025-09-02" },
  { id: "p3", studentId: "SPL-2203", name: "Zainab Suleiman", className: "Primary 5", feeTotal: 90000, paid: 0, lastPaymentDate: null },
  { id: "p4", studentId: "SPL-2204", name: "Ifeoma Nwachukwu", className: "Primary 5", feeTotal: 90000, paid: 90000, lastPaymentDate: "2025-08-29" },
  { id: "p5", studentId: "SPL-2205", name: "Emeka Obi", className: "Primary 6", feeTotal: 95000, paid: 50000, lastPaymentDate: "2025-09-18" },
  { id: "p6", studentId: "SPL-2206", name: "Aisha Mohammed", className: "Primary 6", feeTotal: 95000, paid: 95000, lastPaymentDate: "2025-09-05" },
  { id: "p7", studentId: "SPL-2207", name: "Oluwaseun Adeyemi", className: "JSS1", feeTotal: 110000, paid: 60000, lastPaymentDate: "2025-09-20" },
  { id: "p8", studentId: "SPL-2208", name: "Blessing Eze", className: "JSS1", feeTotal: 110000, paid: 0, lastPaymentDate: null },
  { id: "p9", studentId: "SPL-2209", name: "Kelechi Umeh", className: "JSS2", feeTotal: 115000, paid: 115000, lastPaymentDate: "2025-08-15" },
  { id: "p10", studentId: "SPL-2210", name: "Fatima Yusuf", className: "JSS2", feeTotal: 115000, paid: 70000, lastPaymentDate: "2025-09-10" },
  { id: "p11", studentId: "SPL-2211", name: "Chukwuemeka Duru", className: "JSS3", feeTotal: 120000, paid: 20000, lastPaymentDate: "2025-09-01" },
  { id: "p12", studentId: "SPL-2212", name: "Halima Bello", className: "JSS3", feeTotal: 120000, paid: 120000, lastPaymentDate: "2025-08-20" },
  { id: "p13", studentId: "SPL-2213", name: "Segun Ogunleye", className: "SS1", feeTotal: 140000, paid: 0, lastPaymentDate: null },
  { id: "p14", studentId: "SPL-2214", name: "Ngozi Chukwu", className: "SS1", feeTotal: 140000, paid: 100000, lastPaymentDate: "2025-09-15" },
  { id: "p15", studentId: "SPL-2215", name: "Ibrahim Sani", className: "SS2", feeTotal: 150000, paid: 150000, lastPaymentDate: "2025-08-31" },
  { id: "p16", studentId: "SPL-2216", name: "Adaeze Nnamdi", className: "SS2", feeTotal: 150000, paid: 30000, lastPaymentDate: "2025-09-08" },
  { id: "p17", studentId: "SPL-2217", name: "Yusuf Garba", className: "SS3", feeTotal: 160000, paid: 160000, lastPaymentDate: "2025-08-25" },
  { id: "p18", studentId: "SPL-2218", name: "Grace Effiong", className: "SS3", feeTotal: 160000, paid: 80000, lastPaymentDate: "2025-09-22" },
  { id: "p19", studentId: "SPL-2219", name: "Musa Abdullahi", className: "Primary 6", feeTotal: 95000, paid: 47500, lastPaymentDate: "2025-09-19" },
  { id: "p20", studentId: "SPL-2220", name: "Precious Okonkwo", className: "JSS1", feeTotal: 110000, paid: 110000, lastPaymentDate: "2025-09-03" },
];

export function outstanding(p: Pupil) {
  return p.feeTotal - p.paid;
}

export function statusOf(p: Pupil): PaymentStatus {
  if (p.paid >= p.feeTotal) return "Paid";
  if (p.paid > 0) return "Part-paid";
  return "Owing";
}

export type PaymentMethod = "Cash" | "Bank transfer" | "POS" | "Online";

export type RecordedPayment = {
  receiptNo: string;
  pupilId: string;
  pupilName: string;
  studentId: string;
  className: string;
  amount: number;
  method: PaymentMethod;
  date: string;
  reference: string;
  notes?: string;
};

export const RECORDED_PAYMENTS_SEED: RecordedPayment[] = [
  {
    receiptNo: "RCT-100542",
    pupilId: "p7",
    pupilName: "Oluwaseun Adeyemi",
    studentId: "SPL-2207",
    className: "JSS1",
    amount: 20000,
    method: "Bank transfer",
    date: "2025-09-20",
    reference: "TRX-88291",
    notes: "Second installment",
  },
];

export const BURSAR = {
  name: "Mrs. Funmilayo Adisa",
  role: "Finance Staff",
  school: "Bright Horizon International School",
  staffId: "STF-0042",
};
