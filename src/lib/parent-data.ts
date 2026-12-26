/**
 * Real Supabase-backed data for the Parent dashboard.
 *
 * Replaces the mock `children` array from parent-mock.ts. Fetches the
 * logged-in parent's linked pupils and maps them to the `Child` shape
 * that the existing parent pages already consume.
 */
import { sourceLabel } from "@/components/homework/HomeworkDetails";
import { holidayDates, schoolDays, ymd } from "@/lib/school-days";
import { getSupabase } from "./supabase";
import { useAsync } from "./supabase-data";
import type {
  PupilRow,
  SchoolRow,
  ClassRow,
  HouseRow,
  PaymentRow,
  InvoiceRow,
  AttendanceRow,
  ReportCardRow,
  FeeStructureRow,
  TermRow,
  PaymentDeclarationRow,
  FeeCreditRow,
} from "./supabase-data";
import type { Child, DeclarationSummary } from "./parent-mock";

type ParentFetchResult = {
  children: Child[];
  loading: boolean;
  reload: () => void;
};

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function mapPupilToChild(
  pupil: PupilRow,
  school: SchoolRow | null,
  className: string | null,
  house: HouseRow | null,
  houseSystemEnabled: boolean,
  payments: PaymentRow[],
  invoices: InvoiceRow[],
  attendance: AttendanceRow[],
  reportCards: ReportCardRow[],
  feeStructures: FeeStructureRow[],
  currentTermId: string | null,
  declarations: PaymentDeclarationRow[],
  credits: FeeCreditRow[],
  events: Child["events"] = [],
  assignments: Child["assignments"] = [],
  currentTerm: TermRow | null = null,
  holidayEvents: any[] = [],
  selections: { pupil_id: string; fee_structure_id: string }[] = [],
): Child {
  const firstName = pupil.first_name ?? "";
  const lastName = pupil.last_name ?? "";
  const fullName = `${firstName} ${lastName}`.trim() || "Unknown";
  const initials = `${firstName[0] ?? ""}${lastName[0] ?? ""}`.toUpperCase() || "?";

  // Payments for this pupil — computed FIRST so that paid, outstanding, and
  // lastPayment all derive from the SAME source (the payments table). This
  // prevents the contradiction where "Paid ₦0" appears alongside a real
  // "Last payment ₦15,000,000" — which happened because paid was previously
  // read from invoices.paid_kobo (updated in a separate step from the
  // payments row, so the two could be out of sync).
  const pupilPayments = payments.filter((p) => p.pupil_id === pupil.id);
  const paid = pupilPayments
    .filter((p) => p.status === "success")
    .reduce((sum, p) => sum + p.amount_kobo, 0) / 100;

  // Fees: prefer fee_structures for this class+term; fall back to invoice totals
  const pupilInvoices = invoices.filter((i) => i.pupil_id === pupil.id);
  const latestInvoice = pupilInvoices[0];

  // Filter fee structures to this pupil's class and current term
  const classFees = feeStructures.filter(
    (f) => f.class_id === pupil.class_id && (!currentTermId || f.term_id === currentTermId),
  );

  let termTotal: number;
  let breakdown: { id: string; label: string; term: string; amount: number; status: "Outstanding" | "Paid" | "Partly paid"; optional?: boolean; selected?: boolean }[];

  if (classFees.length > 0) {
    const chosen = new Set(selections.filter((x) => x.pupil_id === pupil.id).map((x) => x.fee_structure_id));
    const billed = (f: FeeStructureRow) => !f.optional || chosen.has(f.id);
    termTotal = classFees.filter(billed).reduce((sum, f) => sum + f.amount_kobo, 0) / 100;
    const lineStatus: "Outstanding" | "Paid" | "Partly paid" =
      paid >= termTotal ? "Paid" : paid > 0 ? "Partly paid" : "Outstanding";
    const termLabel = currentTerm ? `${currentTerm.name} ${currentTerm.session ?? ""}`.trim() : "This term";
    breakdown = classFees.map((f) => ({
      id: f.id,
      label: f.name ?? "Fee",
      term: termLabel,
      amount: f.amount_kobo / 100,
      status: lineStatus,
      optional: !!f.optional,
      selected: billed(f),
    }));
  } else {
    // No fee structures — fall back to invoice total
    termTotal = latestInvoice ? latestInvoice.total_kobo / 100 : 0;
    breakdown = [];
  }

  // Instalment settings: compulsory = true means full payment only
  const allowsInstalments = classFees.length > 0 && classFees.some((f) => f.compulsory === false);
  const minimumPaymentPercent = allowsInstalments ? 50 : 100;

  const mappedPayments = pupilPayments.map((p) => ({
    id: p.id,
    reference: p.reference ?? "—",
    date: fmtDate(p.paid_at),
    amount: p.amount_kobo / 100,
    method: (p.channel === "bank_transfer"
      ? "Bank transfer"
      : p.channel === "ussd"
        ? "USSD"
        : p.channel === "cash"
          ? "Cash"
          : "Card") as "Card" | "Bank transfer" | "USSD" | "Cash",
    status: (p.status === "success"
      ? "Successful"
      : p.status === "pending"
        ? "Pending"
        : "Failed") as "Successful" | "Pending" | "Failed",
    description: "Fee payment",
  }));

  // Attendance for this pupil
  const pupilAttendance = attendance.filter((a) => a.pupil_id === pupil.id);
  const mappedAttendance = pupilAttendance.map((a) => ({
    date: fmtDate(a.on_date),
    status: (a.state === "present"
      ? "Present"
      : a.state === "absent"
        ? "Absent"
        : a.state === "late"
          ? "Late"
          : "Excused") as "Present" | "Absent" | "Late" | "Excused",
    ...(a.note ? { note: a.note } : {}),
  }));

  // Attendance this term: school days are Mon–Fri from the term start, minus public holidays.
  let attendanceTerm: Child["attendanceTerm"];
  if (currentTerm?.starts_on) {
    const today = ymd(new Date());
    const upTo = currentTerm.ends_on && currentTerm.ends_on < today ? currentTerm.ends_on : today;
    const inTerm = pupilAttendance.filter((a) => a.on_date >= currentTerm.starts_on! && a.on_date <= upTo);
    const present = inTerm.filter((a) => a.state === "present" || a.state === "late").length;
    const total = upTo >= currentTerm.starts_on ? schoolDays(currentTerm.starts_on, upTo, holidayDates(holidayEvents)).length : 0;
    attendanceTerm = { present: Math.min(present, Math.max(total, present)), total: Math.max(total, present), label: `${currentTerm.name} ${currentTerm.session}` };
  }

  // Report cards for this pupil
  const pupilReports = reportCards.filter((r) => r.pupil_id === pupil.id);
  const mappedReports = pupilReports.map((r) => ({
    id: r.id,
    term: "Current Term",
    session: "2026/2027",
    published: fmtDate(r.created_at),
    position: "—",
    average: 0,
    attendance: { present: 0, total: 0 },
    subjects: [],
    teacherComment: r.head_remark ?? "",
    principalComment: "",
  }));

  const pupilCredits = credits.filter((c) => c.pupil_id === pupil.id);
  const feeCredit = pupilCredits.reduce((s, c) => s + (c.remaining_amount_kobo ?? 0), 0) / 100;
  const mappedDeclarations: DeclarationSummary[] = declarations
    .filter((d) => d.pupil_id === pupil.id)
    .map((d) => ({
      id: d.id,
      amount: d.amount_kobo / 100,
      date: fmtDate(d.payment_date),
      method: d.method,
      reference: d.reference ?? "—",
      status:
        d.status === "pending"
          ? "Pending"
          : d.status === "approved"
            ? "Approved"
            : d.status === "rejected"
              ? "Rejected"
              : "Needs clarification",
      note: d.note ?? null,
    }));

  return {
    id: pupil.id,
    schoolId: pupil.school_id,
    name: fullName,
    initials,
    studentId: pupil.admission_no ?? "—",
    className: className ?? "Not assigned",
    school: school?.name ?? "Your school",
    houseSystemEnabled,
    ...(house ? { house: { name: house.name, colorToken: "brass", points: house.points, rank: 0 } } : {}),
    fees: {
      termTotal,
      paid,
      feeCredit,
      minimumPaymentPercent,
      dueDate: latestInvoice?.due_on
        ? fmtDate(latestInvoice.due_on)
        : "Not set",
      breakdown,
      termLabel: currentTerm ? `${currentTerm.name} ${currentTerm.session ?? ""}`.trim() : "This term",
    },
    payments: mappedPayments,
    declarations: mappedDeclarations,
    attendance: mappedAttendance,
    ...(attendanceTerm ? { attendanceTerm } : {}),
    assignments,
    events,
    reportCards: mappedReports,
  };
}

/**
 * Fetches the parent's linked pupils from Supabase and maps them to the
 * `Child` type. Returns an empty array (not mock data) when the parent
 * has no linked children yet.
 */
export function useParentChildren(
  userId: string | null | undefined,
): ParentFetchResult {
  const { data, loading, reload } = useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !userId) return [];

    // 1. Fetch pupils linked to this parent
    const { data: pupils, error: pupilError } = await sb
      .from("pupils")
      .select("*")
      .eq("parent_id", userId)
      .order("first_name", { ascending: true });
    if (pupilError) throw pupilError;
    if (!pupils || pupils.length === 0) return [];

    const pupilRows = pupils as PupilRow[];

    // 2. Collect unique school IDs
    const schoolIds = [...new Set(pupilRows.map((p) => p.school_id).filter(Boolean))] as string[];
    if (schoolIds.length === 0) return [];

    // 3. Fetch schools, classes, houses, payments, invoices, attendance, report cards
    //    for each school in parallel
    const schoolData = await Promise.all(
      schoolIds.map(async (schoolId) => {
        const [schoolRes, classesRes, housesRes, paymentsRes, invoicesRes, attendanceRes, reportsRes, feesRes, selRes, termsRes, declRes, credRes, eventsRes, hwRes, subjRes] =
          await Promise.all([
            sb.from("schools").select("*").eq("id", schoolId).maybeSingle(),
            sb.from("classes").select("*").eq("school_id", schoolId),
            sb.from("houses").select("*").eq("school_id", schoolId),
            sb.from("payments").select("*").eq("school_id", schoolId).order("paid_at", { ascending: false }).limit(100),
            sb.from("invoices").select("*").eq("school_id", schoolId).order("created_at", { ascending: false }),
            sb.from("attendance").select("*").eq("school_id", schoolId).order("on_date", { ascending: false }).limit(200),
            sb.from("report_cards").select("*").eq("school_id", schoolId).order("created_at", { ascending: false }),
            sb.from("fee_structures").select("*").eq("school_id", schoolId),
            sb.from("fee_selections").select("pupil_id,fee_structure_id").eq("school_id", schoolId),
            sb.from("terms").select("*").eq("school_id", schoolId),
            sb.from("payment_declarations").select("*").eq("school_id", schoolId).order("created_at", { ascending: false }),
            sb.from("fee_credits").select("*").eq("school_id", schoolId).order("created_at", { ascending: false }),
            sb.from("calendar_events").select("*").eq("school_id", schoolId).order("starts_at", { ascending: true }),
            sb.from("homework").select("*").eq("school_id", schoolId).eq("published", true).order("due_on", { ascending: true }),
            sb.from("subjects").select("id, name").eq("school_id", schoolId),
          ]);

        const terms = (termsRes.data as TermRow[]) ?? [];
        const currentTerm = terms.find((t) => t.is_current) ?? null;

        return {
          schoolId,
          school: (schoolRes.data as SchoolRow) ?? null,
          classes: (classesRes.data as ClassRow[]) ?? [],
          houses: (housesRes.data as HouseRow[]) ?? [],
          events: (eventsRes.data as any[]) ?? [],
          homework: (hwRes.data as any[]) ?? [],
          subjects: (subjRes.data as any[]) ?? [],
          payments: (paymentsRes.data as PaymentRow[]) ?? [],
          invoices: (invoicesRes.data as InvoiceRow[]) ?? [],
          attendance: (attendanceRes.data as AttendanceRow[]) ?? [],
          reportCards: (reportsRes.data as ReportCardRow[]) ?? [],
          feeStructures: (feesRes.data as FeeStructureRow[]) ?? [],
          selections: (selRes.data as any[]) ?? [],
          currentTermId: currentTerm?.id ?? null,
          currentTerm,
          declarations: (declRes.data as PaymentDeclarationRow[]) ?? [],
          credits: (credRes.data as FeeCreditRow[]) ?? [],
        };
      }),
    );

    // 4. Map each pupil to a Child object
    return pupilRows.map((pupil) => {
      const sd = schoolData.find((s) => s.schoolId === pupil.school_id);
      const className =
        sd?.classes.find((c) => c.id === pupil.class_id)?.name ?? null;
      const house =
        sd?.houses.find((h) => h.id === pupil.house_id) ?? null;
      const houseSystemEnabled = (sd?.houses ?? []).length > 0;

      return mapPupilToChild(
        pupil,
        sd?.school ?? null,
        className,
        house,
        houseSystemEnabled,
        sd?.payments ?? [],
        sd?.invoices ?? [],
        sd?.attendance ?? [],
        sd?.reportCards ?? [],
        sd?.feeStructures ?? [],
        sd?.currentTermId ?? null,
        sd?.declarations ?? [],
        sd?.credits ?? [],
        (sd?.events ?? []).map((e: any) => {
          const d = new Date(e.starts_at);
          const kind = e.type === "Holiday" ? "Holiday" : e.type === "Meeting" ? "Meeting" : "Academic";
          return {
            id: e.id,
            title: e.title,
            date: fmtDate(e.starts_at),
            time: Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" }),
            location: e.type ?? "School",
            kind,
          } as Child["events"][number];
        }),
        (sd?.homework ?? [])
          .filter((h: any) => !h.class_id || h.class_id === pupil.class_id)
          .map((h: any) => {
            const overdue = h.due_on ? new Date(h.due_on).getTime() < Date.now() : false;
            return {
              id: h.id,
              subject: (sd?.subjects ?? []).find((x: any) => x.id === h.subject_id)?.name ?? "Homework",
              title: h.title,
              due: h.due_on ? fmtDate(h.due_on) : "No due date",
              status: overdue ? "Overdue" : "Pending",
              detail: [h.given_in_class ? "Given in class" : "", sourceLabel(h) ?? ""].filter(Boolean).join(" · "),
              questions: h.questions ?? "",
            } as Child["assignments"][number];
          }),
        sd?.currentTerm ?? null,
        sd?.events ?? [],
        sd?.selections ?? [],
      );
    });
  }, [userId]);

  return { children: data ?? [], loading, reload };
}
