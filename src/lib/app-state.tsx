/**
 * SchoolPay Lite — shared in-memory application state.
 *
 * One React Context, provided once near the root. No localStorage, no backend.
 * Field names match the live Supabase schema so a later real-backend swap is a
 * drop-in: replace the action bodies with Supabase/Paystack calls.
 *
 * This is the single source of truth that connects every dashboard. Data
 * created in one place (e.g. a Teacher adding a pupil) is visible everywhere
 * it's relevant (e.g. a Parent linking that pupil by code).
 */

import { canonicalUrl } from "./url";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  CUSTOM_DOMAIN_MONTHLY_FEE,
  CUSTOM_DOMAIN_SETUP_FEE,
  type PricingTier,
  foundingPrice,
  regularPrice,
} from "./pricing";

/* ------------------------------------------------------------------ */
/* Types — named to match the live Supabase schema                     */
/* ------------------------------------------------------------------ */

export type Role =
  | "owner"
  | "principal"
  | "finance_staff"
  | "teacher"
  | "student"
  | "parent"
  | "admin"
  | "super_admin";

export type RegistrationStatus =
  | "pending"
  | "provisional"
  | "rejected"
  | "approved";

export type School = {
  id: string;
  name: string;
  address: string;
  state: string;
  phone: string;
  email: string;
  proprietor: string;
  principalName: string;
  principalEmail: string;
  principalPhone: string;
  cacNumber: string;
  moeNumber: string;
  documents: { name: string; type: string }[];
  registrationStatus: RegistrationStatus;
  pricingTier: PricingTier | null;
  /** Tier the school chose at registration (Free schools choose upfront). */
  selectedTierAtRegistration: PricingTier | null;
  houseSystemEnabled: boolean;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  paystackSubaccountCode: string | null;
  subscriptionStatus: "none" | "trial" | "active" | "past_due" | "cancelled";
  customDomainPaid: boolean;
  pupilEstimate: number;
  submittedAt: string;
  rejectionReason?: string;
  reviewNotes?: string;
};

export type Session = {
  role: Role;
  name: string;
  email: string;
  schoolId: string | null;
  staffId?: string;
  studentId?: string;
} | null;

export type Invite = {
  code: string;
  role: "principal" | "teacher" | "finance_staff";
  schoolId: string;
  schoolName: string;
  createdBy: string;
  status: "pending" | "used" | "revoked";
  createdAt: string;
  /** Name/email captured when the invite was created, for the accept screen. */
  inviteeName?: string;
  inviteeEmail?: string;
};

export type Account = {
  id: string;
  role: Role;
  name: string;
  email: string;
  /** Plaintext — client-only demo. Real auth lands in the backend pass. */
  password: string;
  schoolId: string | null;
  staffId?: string;
  studentId?: string;
  /** Pupil ids a parent has linked to their account. */
  parentLinkedPupilIds: string[];
};

export type Pupil = {
  id: string;
  studentId: string;
  name: string;
  className: string;
  house: string;
  guardian: string;
  linkCode: string;
  linked: boolean;
  hasStudentLogin: boolean;
  schoolId: string;
};

export type PaymentSettings = {
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  /** Display-only Paystack reference (no real key client-side). */
  paystackReference: string;
};

export type SubscriptionClaim = {
  id: string;
  schoolId: string;
  schoolName: string;
  tier: PricingTier;
  amount: number;
  reference: string;
  note: string;
  receiptName: string;
  status: "pending" | "confirmed" | "declined";
  submittedAt: string;
};

export type Payment = {
  id: string;
  receiptNumber: string;
  pupilId: string;
  pupilName: string;
  schoolId: string;
  amount: number;
  method: string;
  reference: string;
  status: "successful" | "pending" | "failed";
  date: string;
  description: string;
};

export type ReminderConfig = {
  termiiConnected: boolean;
  termiiApiKey: string;
  termiiSenderId: string;
  whatsappConnected: boolean;
};

export type GradeBoundary = { min: number; grade: string; label: string };

export type ReportCardSettings = {
  caWeight: number;
  examWeight: number;
  gradeBoundaries: GradeBoundary[];
};

export type HelpVideo = {
  id: string;
  title: string;
  description: string;
  videoUrl: string;
  topicTag: string;
  displayOrder: number;
};

export type AuditEntry = {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  target: string;
  ip: string;
};

/* ------------------------------------------------------------------ */
/* Defaults                                                            */
/* ------------------------------------------------------------------ */

const DEFAULT_REPORT_CARD_SETTINGS: ReportCardSettings = {
  caWeight: 40,
  examWeight: 60,
  gradeBoundaries: [
    { min: 75, grade: "A1", label: "Excellent" },
    { min: 70, grade: "B2", label: "Very Good" },
    { min: 65, grade: "B3", label: "Good" },
    { min: 60, grade: "C4", label: "Credit" },
    { min: 55, grade: "C5", label: "Credit" },
    { min: 50, grade: "C6", label: "Credit" },
    { min: 45, grade: "D7", label: "Pass" },
    { min: 40, grade: "E8", label: "Pass" },
    { min: 0, grade: "F9", label: "Fail" },
  ],
};

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

function nowISO(): string {
  return new Date().toISOString();
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function nowLabel(): string {
  return new Date().toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const ID_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomCode(prefix: string, len: number): string {
  let out = "";
  for (let i = 0; i < len; i += 1)
    out += ID_CHARS[Math.floor(Math.random() * ID_CHARS.length)];
  return `${prefix}-${out}`;
}

export function generateInviteCode(role: "principal" | "teacher" | "finance_staff"): string {
  const prefix =
    role === "principal" ? "PRN" : role === "teacher" ? "TCH" : "FIN";
  return `${prefix}-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
}

export function generateStudentId(schoolPrefix = "SPL"): string {
  const n = Math.floor(1000 + Math.random() * 8999);
  return `${schoolPrefix}/${new Date().getFullYear().toString().slice(2)}/${n}`;
}

export function generateLinkCode(): string {
  let out = "";
  for (let i = 0; i < 6; i += 1)
    out += ID_CHARS[Math.floor(Math.random() * ID_CHARS.length)];
  return `LNK-${out}`;
}

export function generateReceiptNumber(): string {
  return `RCP-${Date.now().toString().slice(-8)}${Math.floor(Math.random() * 90 + 10)}`;
}

/** Where the app is being served from — used to build shareable invite links. */
function inviteLink(code: string): string {
  // Built from the trusted APP_URL, never the request Host / window origin,
  // so an invite link always points at the canonical SchoolPay origin.
  return canonicalUrl(`/accept-invite?code=${code}`);
}

/* ------------------------------------------------------------------ */
/* Context shape                                                       */
/* ------------------------------------------------------------------ */

type AppState = {
  schools: School[];
  session: Session;
  accounts: Account[];
  invites: Invite[];
  pupils: Pupil[];
  paymentSettings: PaymentSettings;
  subscriptionClaims: SubscriptionClaim[];
  payments: Payment[];
  reminderConfig: ReminderConfig;
  reportCardSettings: ReportCardSettings;
  helpVideos: HelpVideo[];
  auditLog: AuditEntry[];

  // session
  setSession: (s: Session) => void;
  signOut: () => void;

  // registration / schools
  registerSchool: (input: SchoolRegistrationInput) => string;
  approveSchool: (
    schoolId: string,
    decision: "approved" | "provisional",
    tier: PricingTier,
    notes?: string,
  ) => void;
  rejectSchool: (schoolId: string, reason: string, notes?: string) => void;
  suspendSchool: (schoolId: string) => void;
  reactivateSchool: (schoolId: string) => void;
  updateSchool: (schoolId: string, patch: Partial<School>) => void;
  schoolById: (id: string | null | undefined) => School | undefined;
  currentSchool: () => School | undefined;

  // invites
  createInvite: (
    role: "principal" | "teacher" | "finance_staff",
    schoolId: string,
    createdBy: string,
    inviteeName?: string,
    inviteeEmail?: string,
  ) => Invite;
  revokeInvite: (code: string) => void;
  findInvite: (code: string) => Invite | undefined;
  acceptInvite: (code: string, name: string, email: string, password: string) =>
    | { ok: true; role: Role }
    | { ok: false; error: string };

  // accounts / auth
  signUpParent: (name: string, email: string, password: string) =>
    | { ok: true }
    | { ok: false; error: string };
  signIn: (identifier: string, password: string) =>
    | { ok: true; role: Role }
    | { ok: false; error: string };
  signInStaff: (email: string, password: string) =>
    | { ok: true; role: Role }
    | { ok: false; error: string };

  // pupils
  addPupil: (input: {
    name: string;
    className: string;
    schoolId: string;
    house?: string;
  }) => Pupil;
  bulkAddPupils: (
    rows: { name: string; className: string }[],
    schoolId: string,
  ) => Pupil[];
  linkChild: (
    parentAccountId: string,
    linkCode: string,
  ) => { ok: true; pupil: Pupil } | { ok: false; error: string };
  pupilsForSchool: (schoolId: string | null | undefined) => Pupil[];

  // payments
  recordPayment: (input: {
    pupilId: string;
    schoolId: string;
    amount: number;
    method: string;
    reference: string;
    description: string;
  }) => Payment;
  paymentsForSchool: (schoolId: string | null | undefined) => Payment[];

  // platform payment settings (admin)
  savePaymentSettings: (patch: Partial<PaymentSettings>) => void;

  // subscription claims
  submitSubscriptionClaim: (input: {
    schoolId: string;
    tier: PricingTier;
    amount: number;
    reference: string;
    note: string;
    receiptName: string;
  }) => void;
  confirmSubscriptionClaim: (claimId: string) => void;
  declineSubscriptionClaim: (claimId: string) => void;

  // reminders
  saveReminderConfig: (patch: Partial<ReminderConfig>) => void;
  /** SMS if Termii connected, else email fallback. */
  reminderChannel: () => "sms" | "email";

  // report card settings
  saveReportCardSettings: (patch: Partial<ReportCardSettings>) => void;

  // help videos
  addHelpVideo: (v: Omit<HelpVideo, "id">) => void;
  updateHelpVideo: (id: string, patch: Partial<HelpVideo>) => void;
  removeHelpVideo: (id: string) => void;
  helpVideoByTopic: (topicTag: string) => HelpVideo | undefined;

  // audit
  logAction: (actor: string, role: string, action: string, target: string) => void;

  // invite link helper (exposed for UI)
  inviteLinkFor: (code: string) => string;
};

const Ctx = createContext<AppState | null>(null);

export type SchoolRegistrationInput = {
  name: string;
  address: string;
  state: string;
  phone: string;
  email: string;
  proprietor: string;
  principalName: string;
  principalEmail: string;
  principalPhone: string;
  cacNumber: string;
  moeNumber: string;
  documents: { name: string; type: string }[];
  selectedTier: PricingTier;
  pupilEstimate: number;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  ownerPassword: string;
};

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [schools, setSchools] = useState<School[]>([]);
  const [session, setSession] = useState<Session>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [pupils, setPupils] = useState<Pupil[]>([]);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>({
    bankName: "",
    bankAccountNumber: "",
    bankAccountName: "",
    paystackReference: "Paystack — connected (platform-managed)",
  });
  const [subscriptionClaims, setSubscriptionClaims] = useState<
    SubscriptionClaim[]
  >([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [reminderConfig, setReminderConfig] = useState<ReminderConfig>({
    termiiConnected: false,
    termiiApiKey: "",
    termiiSenderId: "",
    whatsappConnected: false,
  });
  const [reportCardSettings, setReportCardSettings] = useState<ReportCardSettings>(
    DEFAULT_REPORT_CARD_SETTINGS,
  );
  const [helpVideos, setHelpVideos] = useState<HelpVideo[]>([]);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);

  const logAction = useCallback(
    (actor: string, role: string, action: string, target: string) => {
      setAuditLog((prev) => [
        {
          id: uid("log"),
          timestamp: nowLabel(),
          actor,
          role,
          action,
          target,
          ip: "—",
        },
        ...prev,
      ]);
    },
    [],
  );

  const setSessionCb = useCallback((s: Session) => setSession(s), []);
  const signOut = useCallback(() => setSession(null), []);

  const schoolById = useCallback(
    (id: string | null | undefined) =>
      id ? schools.find((s) => s.id === id) : undefined,
    [schools],
  );

  const currentSchool = useCallback(
    () => (session?.schoolId ? schools.find((s) => s.id === session.schoolId) : undefined),
    [session, schools],
  );

  const registerSchool = useCallback(
    (input: SchoolRegistrationInput): string => {
      const id = uid("sch");
      const school: School = {
        id,
        name: input.name,
        address: input.address,
        state: input.state,
        phone: input.phone,
        email: input.email,
        proprietor: input.proprietor,
        principalName: input.principalName,
        principalEmail: input.principalEmail,
        principalPhone: input.principalPhone,
        cacNumber: input.cacNumber,
        moeNumber: input.moeNumber,
        documents: input.documents,
        registrationStatus: "pending",
        pricingTier: null,
        selectedTierAtRegistration: input.selectedTier,
        houseSystemEnabled: false,
        bankName: "",
        bankAccountNumber: "",
        bankAccountName: "",
        paystackSubaccountCode: null,
        subscriptionStatus: input.selectedTier === "Free" ? "active" : "trial",
        customDomainPaid: false,
        pupilEstimate: input.pupilEstimate,
        submittedAt: today(),
      };
      setSchools((prev) => [...prev, school]);

      // Create the Owner account + session immediately.
      const ownerAccount: Account = {
        id: uid("acc"),
        role: "owner",
        name: input.ownerName,
        email: input.ownerEmail,
        password: input.ownerPassword,
        schoolId: id,
        parentLinkedPupilIds: [],
      };
      setAccounts((prev) => [...prev, ownerAccount]);
      setSession({
        role: "owner",
        name: input.ownerName,
        email: input.ownerEmail,
        schoolId: id,
      });
      logAction(input.ownerName, "Owner", "Submitted school registration", input.name);
      return id;
    },
    [logAction],
  );

  const approveSchool = useCallback(
    (
      schoolId: string,
      decision: "approved" | "provisional",
      tier: PricingTier,
      notes?: string,
    ) => {
      setSchools((prev) =>
        prev.map((s) =>
          s.id === schoolId
            ? {
                ...s,
                registrationStatus: decision,
                pricingTier: tier,
                ...(notes !== undefined ? { ...(notes !== undefined ? { reviewNotes: notes } : {}) } : {}),
              }
            : s,
        ),
      );
      const school = schools.find((s) => s.id === schoolId);
      // On full approval, create the Principal's pending invite from the
      // contact info captured at registration.
      if (decision === "approved" && school) {
        const code = generateInviteCode("principal");
        setInvites((prev) => [
          {
            code,
            role: "principal",
            schoolId,
            schoolName: school.name,
            createdBy: "Platform Admin",
            status: "pending",
            createdAt: nowISO(),
            inviteeName: school.principalName,
            inviteeEmail: school.principalEmail,
          },
          ...prev,
        ]);
      }
      logAction(
        "Platform Admin",
        "Admin",
        decision === "approved" ? "Approved school" : "Approved provisionally",
        school?.name ?? schoolId,
      );
    },
    [logAction, schools],
  );

  const rejectSchool = useCallback(
    (schoolId: string, reason: string, notes?: string) => {
      setSchools((prev) =>
        prev.map((s) =>
          s.id === schoolId
            ? { ...s, registrationStatus: "rejected", rejectionReason: reason, ...(notes !== undefined ? { reviewNotes: notes } : {}) }
            : s,
        ),
      );
      const school = schools.find((s) => s.id === schoolId);
      logAction(
        "Platform Admin",
        "Admin",
        "Rejected application",
        school?.name ?? schoolId,
      );
    },
    [logAction, schools],
  );

  const suspendSchool = useCallback(
    (schoolId: string) => {
      setSchools((prev) =>
        prev.map((s) =>
          s.id === schoolId
            ? { ...s, subscriptionStatus: "cancelled" }
            : s,
        ),
      );
      logAction("Platform Admin", "Admin", "Suspended school", schoolById(schoolId)?.name ?? schoolId);
    },
    [logAction, schoolById],
  );

  const reactivateSchool = useCallback(
    (schoolId: string) => {
      setSchools((prev) =>
        prev.map((s) =>
          s.id === schoolId ? { ...s, subscriptionStatus: "active" } : s,
        ),
      );
      logAction("Platform Admin", "Admin", "Reactivated school", schoolById(schoolId)?.name ?? schoolId);
    },
    [logAction, schoolById],
  );

  const updateSchool = useCallback(
    (schoolId: string, patch: Partial<School>) => {
      setSchools((prev) =>
        prev.map((s) => (s.id === schoolId ? { ...s, ...patch } : s)),
      );
    },
    [],
  );

  const createInvite = useCallback(
    (
      role: "principal" | "teacher" | "finance_staff",
      schoolId: string,
      createdBy: string,
      inviteeName?: string,
      inviteeEmail?: string,
    ): Invite => {
      const school = schools.find((s) => s.id === schoolId);
      const code = generateInviteCode(role);
      const invite: Invite = {
        code,
        role,
        schoolId,
        schoolName: school?.name ?? "",
        createdBy,
        status: "pending",
        createdAt: nowISO(),
        ...(inviteeName !== undefined ? { inviteeName } : {}),
        ...(inviteeEmail !== undefined ? { inviteeEmail } : {}),
      };
      setInvites((prev) => {
        // Replace any existing pending invite for the same role+school.
        const without = prev.filter(
          (i) => !(i.role === role && i.schoolId === schoolId && i.status === "pending"),
        );
        return [invite, ...without];
      });
      return invite;
    },
    [schools],
  );

  const revokeInvite = useCallback((code: string) => {
    setInvites((prev) =>
      prev.map((i) => (i.code === code ? { ...i, status: "revoked" } : i)),
    );
  }, []);

  const findInvite = useCallback(
    (code: string) => invites.find((i) => i.code === code.toUpperCase()),
    [invites],
  );

  const acceptInvite = useCallback(
    (code: string, name: string, email: string, password: string) => {
      const invite = invites.find(
        (i) => i.code === code.toUpperCase(),
      );
      if (!invite) return { ok: false as const, error: "Invalid invite code." };
      if (invite.status === "used")
        return { ok: false as const, error: "This invite code has already been used." };
      if (invite.status === "revoked")
        return { ok: false as const, error: "This invite code has been revoked." };

      const account: Account = {
        id: uid("acc"),
        role: invite.role,
        name,
        email,
        password,
        schoolId: invite.schoolId,
        staffId: `STF-${Math.floor(1000 + Math.random() * 8999)}`,
        parentLinkedPupilIds: [],
      };
      setAccounts((prev) => [...prev, account]);
      setInvites((prev) =>
        prev.map((i) => (i.code === invite.code ? { ...i, status: "used" } : i)),
      );
      setSession({
        role: invite.role,
        name,
        email,
        schoolId: invite.schoolId,
        ...(account.staffId !== undefined ? { staffId: account.staffId } : {}),
      });
      logAction(name, invite.role, "Accepted invite", invite.schoolName);
      return { ok: true as const, role: invite.role };
    },
    [invites, logAction],
  );

  const signUpParent = useCallback(
    (name: string, email: string, password: string) => {
      if (accounts.some((a) => a.email.toLowerCase() === email.toLowerCase()))
        return { ok: false as const, error: "An account with this email already exists." };
      const account: Account = {
        id: uid("acc"),
        role: "parent",
        name,
        email,
        password,
        schoolId: null,
        parentLinkedPupilIds: [],
      };
      setAccounts((prev) => [...prev, account]);
      setSession({ role: "parent", name, email, schoolId: null });
      logAction(name, "Parent", "Created parent account", email);
      return { ok: true as const };
    },
    [accounts, logAction],
  );

  const signIn = useCallback(
    (identifier: string, password: string) => {
      const id = identifier.trim().toLowerCase();
      // Match by email OR studentId (students log in with their Student ID).
      const account = accounts.find(
        (a) =>
          a.email.toLowerCase() === id ||
          (a.studentId && a.studentId.toLowerCase() === id),
      );
      if (!account || account.password !== password)
        return { ok: false as const, error: "Invalid credentials." };
      setSession({
        role: account.role,
        name: account.name,
        email: account.email,
        schoolId: account.schoolId,
        ...(account.staffId !== undefined ? { staffId: account.staffId } : {}),
        ...(account.studentId !== undefined ? { studentId: account.studentId } : {}),
      });
      return { ok: true as const, role: account.role };
    },
    [accounts],
  );

  const signInStaff = useCallback(
    (email: string, password: string) => {
      const id = email.trim().toLowerCase();
      const account = accounts.find((a) => a.email.toLowerCase() === id);
      if (!account || account.password !== password)
        return { ok: false as const, error: "Invalid staff credentials." };
      if (account.role !== "admin" && account.role !== "super_admin")
        return { ok: false as const, error: "This sign-in is for platform staff only." };
      setSession({
        role: account.role,
        name: account.name,
        email: account.email,
        schoolId: account.schoolId,
      });
      return { ok: true as const, role: account.role };
    },
    [accounts],
  );

  const addPupil = useCallback(
    (input: { name: string; className: string; schoolId: string; house?: string }) => {
      const school = schools.find((s) => s.id === input.schoolId);
      const prefix = school?.name?.slice(0, 3).toUpperCase() || "SPL";
      const pupil: Pupil = {
        id: uid("pup"),
        studentId: generateStudentId(prefix),
        name: input.name,
        className: input.className,
        house: input.house ?? "Unassigned",
        guardian: "Not linked yet",
        linkCode: generateLinkCode(),
        linked: false,
        hasStudentLogin: false,
        schoolId: input.schoolId,
      };
      setPupils((prev) => [pupil, ...prev]);
      return pupil;
    },
    [schools],
  );

  const bulkAddPupils = useCallback(
    (rows: { name: string; className: string }[], schoolId: string) => {
      const school = schools.find((s) => s.id === schoolId);
      const prefix = school?.name?.slice(0, 3).toUpperCase() || "SPL";
      const created: Pupil[] = rows.map((r) => ({
        id: uid("pup"),
        studentId: generateStudentId(prefix),
        name: r.name,
        className: r.className,
        house: "Unassigned",
        guardian: "Not linked yet",
        linkCode: generateLinkCode(),
        linked: false,
        hasStudentLogin: false,
        schoolId,
      }));
      setPupils((prev) => [...created, ...prev]);
      return created;
    },
    [schools],
  );

  const linkChild = useCallback(
    (parentAccountId: string, linkCode: string) => {
      const pupil = pupils.find(
        (p) => p.linkCode.toUpperCase() === linkCode.toUpperCase().trim(),
      );
      if (!pupil) return { ok: false as const, error: "No pupil matches that linking code." };
      if (pupil.linked)
        return { ok: false as const, error: "That pupil is already linked to a parent." };
      setPupils((prev) =>
        prev.map((p) =>
          p.id === pupil.id
            ? { ...p, linked: true, guardian: "Linked parent" }
            : p,
        ),
      );
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === parentAccountId
            ? { ...a, parentLinkedPupilIds: [...a.parentLinkedPupilIds, pupil.id] }
            : a,
        ),
      );
      return { ok: true as const, pupil };
    },
    [pupils],
  );

  const pupilsForSchool = useCallback(
    (schoolId: string | null | undefined) =>
      schoolId ? pupils.filter((p) => p.schoolId === schoolId) : [],
    [pupils],
  );

  const recordPayment = useCallback(
    (input: {
      pupilId: string;
      schoolId: string;
      amount: number;
      method: string;
      reference: string;
      description: string;
    }) => {
      const pupil = pupils.find((p) => p.id === input.pupilId);
      const payment: Payment = {
        id: uid("pay"),
        receiptNumber: generateReceiptNumber(),
        pupilId: input.pupilId,
        pupilName: pupil?.name ?? "Pupil",
        schoolId: input.schoolId,
        amount: input.amount,
        method: input.method,
        reference: input.reference,
        status: "successful",
        date: today(),
        description: input.description,
      };
      setPayments((prev) => [payment, ...prev]);
      logAction(
        session?.name ?? "Finance Staff",
        "Finance Staff",
        "Recorded payment",
        `${pupil?.name ?? "Pupil"} — ₦${input.amount.toLocaleString("en-NG")}`,
      );
      return payment;
    },
    [pupils, session, logAction],
  );

  const paymentsForSchool = useCallback(
    (schoolId: string | null | undefined) =>
      schoolId ? payments.filter((p) => p.schoolId === schoolId) : [],
    [payments],
  );

  const savePaymentSettings = useCallback((patch: Partial<PaymentSettings>) => {
    setPaymentSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const submitSubscriptionClaim = useCallback(
    (input: {
      schoolId: string;
      tier: PricingTier;
      amount: number;
      reference: string;
      note: string;
      receiptName: string;
    }) => {
      const school = schools.find((s) => s.id === input.schoolId);
      const claim: SubscriptionClaim = {
        id: uid("claim"),
        schoolId: input.schoolId,
        schoolName: school?.name ?? "",
        tier: input.tier,
        amount: input.amount,
        reference: input.reference,
        note: input.note,
        receiptName: input.receiptName,
        status: "pending",
        submittedAt: today(),
      };
      setSubscriptionClaims((prev) => [claim, ...prev]);
      logAction(
        session?.name ?? "Principal",
        "Principal",
        "Submitted subscription payment",
        school?.name ?? input.schoolId,
      );
    },
    [schools, session, logAction],
  );

  const confirmSubscriptionClaim = useCallback(
    (claimId: string) => {
      setSubscriptionClaims((prev) =>
        prev.map((c) =>
          c.id === claimId ? { ...c, status: "confirmed" } : c,
        ),
      );
      const claim = subscriptionClaims.find((c) => c.id === claimId);
      if (claim)
        setSchools((prev) =>
          prev.map((s) =>
            s.id === claim.schoolId
              ? { ...s, subscriptionStatus: "active", pricingTier: claim.tier }
              : s,
          ),
        );
      logAction(
        "Platform Admin",
        "Admin",
        "Confirmed subscription payment",
        claim?.schoolName ?? claimId,
      );
    },
    [subscriptionClaims, logAction],
  );

  const declineSubscriptionClaim = useCallback(
    (claimId: string) => {
      setSubscriptionClaims((prev) =>
        prev.map((c) => (c.id === claimId ? { ...c, status: "declined" } : c)),
      );
      logAction("Platform Admin", "Admin", "Declined subscription payment", claimId);
    },
    [logAction],
  );

  const saveReminderConfig = useCallback(
    (patch: Partial<ReminderConfig>) => {
      setReminderConfig((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  const reminderChannel = useCallback(
    () => (reminderConfig.termiiConnected ? "sms" : "email"),
    [reminderConfig],
  );

  const saveReportCardSettings = useCallback(
    (patch: Partial<ReportCardSettings>) => {
      setReportCardSettings((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  const addHelpVideo = useCallback((v: Omit<HelpVideo, "id">) => {
    setHelpVideos((prev) => [...prev, { ...v, id: uid("hv") }]);
  }, []);
  const updateHelpVideo = useCallback(
    (id: string, patch: Partial<HelpVideo>) => {
      setHelpVideos((prev) =>
        prev.map((v) => (v.id === id ? { ...v, ...patch } : v)),
      );
    },
    [],
  );
  const removeHelpVideo = useCallback((id: string) => {
    setHelpVideos((prev) => prev.filter((v) => v.id !== id));
  }, []);
  const helpVideoByTopic = useCallback(
    (topicTag: string) => helpVideos.find((v) => v.topicTag === topicTag),
    [helpVideos],
  );

  const inviteLinkFor = useCallback(
    (code: string) => inviteLink(code),
    [],
  );

  const value = useMemo<AppState>(
    () => ({
      schools,
      session,
      accounts,
      invites,
      pupils,
      paymentSettings,
      subscriptionClaims,
      payments,
      reminderConfig,
      reportCardSettings,
      helpVideos,
      auditLog,
      setSession: setSessionCb,
      signOut,
      registerSchool,
      approveSchool,
      rejectSchool,
      suspendSchool,
      reactivateSchool,
      updateSchool,
      schoolById,
      currentSchool,
      createInvite,
      revokeInvite,
      findInvite,
      acceptInvite,
      signUpParent,
      signIn,
      signInStaff,
      addPupil,
      bulkAddPupils,
      linkChild,
      pupilsForSchool,
      recordPayment,
      paymentsForSchool,
      savePaymentSettings,
      submitSubscriptionClaim,
      confirmSubscriptionClaim,
      declineSubscriptionClaim,
      saveReminderConfig,
      reminderChannel,
      saveReportCardSettings,
      addHelpVideo,
      updateHelpVideo,
      removeHelpVideo,
      helpVideoByTopic,
      logAction,
      inviteLinkFor,
    }),
    [
      schools, session, accounts, invites, pupils, paymentSettings,
      subscriptionClaims, payments, reminderConfig, reportCardSettings,
      helpVideos, auditLog, setSessionCb, signOut, registerSchool,
      approveSchool, rejectSchool, suspendSchool, reactivateSchool,
      updateSchool, schoolById, currentSchool, createInvite, revokeInvite,
      findInvite, acceptInvite, signUpParent, signIn, signInStaff, addPupil,
      bulkAddPupils, linkChild, pupilsForSchool, recordPayment,
      paymentsForSchool, savePaymentSettings, submitSubscriptionClaim,
      confirmSubscriptionClaim, declineSubscriptionClaim, saveReminderConfig,
      reminderChannel, saveReportCardSettings, addHelpVideo, updateHelpVideo,
      removeHelpVideo, helpVideoByTopic, logAction, inviteLinkFor,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp must be used within AppStateProvider");
  return ctx;
}

/* ------------------------------------------------------------------ */
/* Convenience hooks                                                   */
/* ------------------------------------------------------------------ */

/** A role-based route guard. Returns the session or null. */
export function useRequireRole(allowed: Role[]): Session {
  const { session } = useApp();
  return session && allowed.includes(session.role) ? session : null;
}

export function roleDashboard(role: Role): string {
  switch (role) {
    case "owner":
      return "/dashboard/owner";
    case "principal":
      return "/principal";
    case "finance_staff":
      return "/finance";
    case "teacher":
      return "/teacher";
    case "student":
      return "/student";
    case "parent":
      return "/parent";
    case "admin":
      return "/admin";
    case "super_admin":
      return "/dashboard/super-admin";
    default:
      return "/";
  }
}

// Re-export pricing helpers for convenience in components.
export {
  CUSTOM_DOMAIN_MONTHLY_FEE,
  CUSTOM_DOMAIN_SETUP_FEE,
  foundingPrice,
  regularPrice,
};
