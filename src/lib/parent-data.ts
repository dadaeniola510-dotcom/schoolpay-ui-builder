/**
 * Real Supabase-backed data for the Parent dashboard.
 *
 * Replaces the mock `children` array from parent-mock.ts. Fetches the
 * logged-in parent's linked pupils and maps them to the `Child` shape
 * that the existing parent pages already consume.
 */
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
} from "./supabase-data";
import type { Child } from "./parent-mock";

type ParentFetchResult = {
  children: Child[];
  loading: boolean;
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
): Child {
  const firstName = pupil.first_name ?? "";
  const lastName = pupil.last_name ?? "";
  const fullName = `${firstName} ${lastName}`.trim() || "Unknown";
  const initials = `${firstName[0] ?? ""}${lastName[0] ?? ""}`.toUpperCase() || "?";

  // Fees: use the latest invoice for this pupil, fall back to 0
  const pupilInvoices = invoices.filter((i) => i.pupil_id === pupil.id);
  const latestInvoice = pupilInvoices[0];
  const termTotal = latestInvoice ? latestInvoice.total_kobo / 100 : 0;
  const paid = latestInvoice ? latestInvoice.paid_kobo / 100 : 0;

  // Payments for this pupil
  const pupilPayments = payments.filter((p) => p.pupil_id === pupil.id);
  const mappedPayments = pupilPayments.map((p) => ({
    id: p.id,
    reference: p.reference ?? "—",
    date: fmtDate(p.paid_at),
    amount: p.amount_kobo / 100,
    method: (p.channel === "bank_transfer"
      ? "Bank transfer"
      : p.channel === "ussd"
        ? "USSD"
        : "Card") as "Card" | "Bank transfer" | "USSD",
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
    note: a.note ?? undefined,
  }));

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

  return {
    id: pupil.id,
    name: fullName,
    initials,
    studentId: pupil.admission_no ?? "—",
    className: className ?? "Not assigned",
    school: school?.name ?? "Your school",
    houseSystemEnabled,
    house: house
      ? { name: house.name, colorToken: "brass", points: house.points, rank: 0 }
      : undefined,
    fees: {
      termTotal,
      paid,
      minimumPaymentPercent: 30,
      dueDate: latestInvoice?.due_on
        ? fmtDate(latestInvoice.due_on)
        : "Not set",
      breakdown: [],
    },
    payments: mappedPayments,
    attendance: mappedAttendance,
    assignments: [],
    events: [],
    reportCards: mappedReports,
    plan: undefined,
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
        const [schoolRes, classesRes, housesRes, paymentsRes, invoicesRes, attendanceRes, reportsRes] =
          await Promise.all([
            sb.from("schools").select("*").eq("id", schoolId).maybeSingle(),
            sb.from("classes").select("*").eq("school_id", schoolId),
            sb.from("houses").select("*").eq("school_id", schoolId),
            sb.from("payments").select("*").eq("school_id", schoolId).order("paid_at", { ascending: false }).limit(100),
            sb.from("invoices").select("*").eq("school_id", schoolId).order("created_at", { ascending: false }),
            sb.from("attendance").select("*").eq("school_id", schoolId).order("on_date", { ascending: false }).limit(200),
            sb.from("report_cards").select("*").eq("school_id", schoolId).order("created_at", { ascending: false }),
          ]);

        return {
          schoolId,
          school: (schoolRes.data as SchoolRow) ?? null,
          classes: (classesRes.data as ClassRow[]) ?? [],
          houses: (housesRes.data as HouseRow[]) ?? [],
          payments: (paymentsRes.data as PaymentRow[]) ?? [],
          invoices: (invoicesRes.data as InvoiceRow[]) ?? [],
          attendance: (attendanceRes.data as AttendanceRow[]) ?? [],
          reportCards: (reportsRes.data as ReportCardRow[]) ?? [],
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
      );
    });
  }, [userId]);

  return { children: data ?? [], loading, reload };
}
