/**
 * Admissions applications server functions.
 *
 *  - submitAdmissionApplicationServer: PUBLIC (no auth) — a parent submits an
 *    application from the public school homepage. Writes with the service-role
 *    key so anonymous callers can't hit RLS.
 *  - getSchoolClassesPublicServer: PUBLIC — returns the school's class list
 *    (id + name) so the public application form can populate the class picker.
 *  - listAdmissionApplicationsServer: principal/owner — every application for
 *    the school, newest first.
 *  - decideAdmissionApplicationServer: principal/owner — Accept creates a real
 *    pupil (same Student-ID generation + class assignment as the teacher flow)
 *    and links it to the application; Reject just marks it rejected.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireSchoolAdmin } from "./auth-guard.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

export type AdmissionApplicationRow = {
  id: string;
  child_first_name: string;
  child_last_name: string | null;
  date_of_birth: string | null;
  parent_name: string;
  parent_phone: string;
  parent_email: string | null;
  class_id: string | null;
  class_name: string | null;
  message: string | null;
  status: "pending" | "accepted" | "rejected";
  pupil_id: string | null;
  pupil_admission_no: string | null;
  reviewed_at: string | null;
  created_at: string;
};

/* ------------------------------------------------------------------ */
/* Public: class list for the application form                         */
/* ------------------------------------------------------------------ */

export const getSchoolClassesPublicServer = createServerFn({ method: "GET" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; classes: { id: string; name: string }[] } | { ok: false; error: string }> => {
    const sb = svcClient();
    const { data: classes, error } = await sb
      .from("classes")
      .select("id, name")
      .eq("school_id", data.schoolId)
      .order("name", { ascending: true });
    if (error) return { ok: false, error: error.message };
    return { ok: true, classes: (classes ?? []) as { id: string; name: string }[] };
  });

/* ------------------------------------------------------------------ */
/* Public: submit an application                                       */
/* ------------------------------------------------------------------ */

export type SubmitApplicationInput = {
  schoolId: string;
  childFirstName: string;
  childLastName: string;
  dateOfBirth: string; // ISO yyyy-mm-dd
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  classId: string;
  message: string;
};

export const submitAdmissionApplicationServer = createServerFn({ method: "POST" })
  .validator((input: SubmitApplicationInput) => input)
  .handler(async ({ data }): Promise<{ ok: true; id: string } | { ok: false; error: string }> => {
    const schoolId = (data.schoolId ?? "").trim();
    const childFirstName = (data.childFirstName ?? "").trim();
    const parentName = (data.parentName ?? "").trim();
    const parentPhone = (data.parentPhone ?? "").trim();
    const classId = (data.classId ?? "").trim();
    const parentEmail = (data.parentEmail ?? "").trim();

    if (!schoolId) return { ok: false, error: "School not found." };
    if (!childFirstName) return { ok: false, error: "Enter the child's first name." };
    if (!parentName) return { ok: false, error: "Enter the parent or guardian's name." };
    if (!parentPhone) return { ok: false, error: "Enter a contact phone number." };
    if (parentEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail))
      return { ok: false, error: "Enter a valid email or leave it blank." };
    if (!classId) return { ok: false, error: "Choose a class to apply for." };
    if (
      childFirstName.length > 80 ||
      parentName.length > 120 ||
      parentPhone.length > 30 ||
      parentEmail.length > 200 ||
      (data.message ?? "").length > 2000 ||
      (data.childLastName ?? "").length > 80
    )
      return { ok: false, error: "One of the fields is too long." };
    if (data.dateOfBirth && !/^\d{4}-\d{2}-\d{2}$/.test(data.dateOfBirth))
      return { ok: false, error: "Enter a valid date of birth." };

    const sb = svcClient();

    // Spam guard: same phone may not apply more than 5 times an hour,
    // and one school can't be flooded with more than 100 an hour.
    const since = new Date(Date.now() - 3600_000).toISOString();
    const [{ count: byPhone }, { count: bySchool }] = await Promise.all([
      sb.from("admissions_applications").select("id", { count: "exact", head: true })
        .eq("school_id", schoolId).eq("parent_phone", parentPhone).gte("created_at", since),
      sb.from("admissions_applications").select("id", { count: "exact", head: true })
        .eq("school_id", schoolId).gte("created_at", since),
    ]);
    if ((byPhone ?? 0) >= 5 || (bySchool ?? 0) >= 100)
      return { ok: false, error: "Too many applications right now. Please try again later." };

    // Verify the class belongs to this school and capture its name.
    const { data: cls, error: clsErr } = await sb
      .from("classes")
      .select("id, name, school_id")
      .eq("id", classId)
      .maybeSingle();
    if (clsErr) return { ok: false, error: clsErr.message };
    if (!cls || cls.school_id !== schoolId)
      return { ok: false, error: "That class isn't available for this school." };

    const { data: inserted, error: insertErr } = await sb
      .from("admissions_applications")
      .insert({
        school_id: schoolId,
        child_first_name: childFirstName,
        child_last_name: (data.childLastName ?? "").trim() || null,
        date_of_birth: data.dateOfBirth || null,
        parent_name: parentName,
        parent_phone: parentPhone,
        parent_email: parentEmail || null,
        class_id: classId,
        class_name: cls.name,
        message: (data.message ?? "").trim() || null,
        status: "pending",
      })
      .select("id")
      .single();

    if (insertErr) return { ok: false, error: insertErr.message };
    return { ok: true, id: inserted.id };
  });

/* ------------------------------------------------------------------ */
/* Principal/owner: list applications                                  */
/* ------------------------------------------------------------------ */

export const listAdmissionApplicationsServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; applications: AdmissionApplicationRow[] } | { ok: false; error: string }> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();
    const { data: rows, error } = await sb
      .from("admissions_applications")
      .select("id, child_first_name, child_last_name, date_of_birth, parent_name, parent_phone, parent_email, class_id, class_name, message, status, pupil_id, reviewed_at, created_at, pupils(admission_no)")
      .eq("school_id", data.schoolId)
      .order("created_at", { ascending: false });

    if (error) return { ok: false, error: error.message };

    const applications: AdmissionApplicationRow[] = (rows ?? []).map((r: any) => ({
      id: r.id,
      child_first_name: r.child_first_name,
      child_last_name: r.child_last_name,
      date_of_birth: r.date_of_birth,
      parent_name: r.parent_name,
      parent_phone: r.parent_phone,
      parent_email: r.parent_email,
      class_id: r.class_id,
      class_name: r.class_name,
      message: r.message,
      status: r.status,
      pupil_id: r.pupil_id,
      pupil_admission_no: r.pupils?.admission_no ?? null,
      reviewed_at: r.reviewed_at,
      created_at: r.created_at,
    }));

    return { ok: true, applications };
  });

/* ------------------------------------------------------------------ */
/* Principal/owner: accept or reject                                   */
/* ------------------------------------------------------------------ */

export type DecideResult =
  | { ok: true; status: "accepted" | "rejected"; admissionNo?: string; pupilId?: string }
  | { ok: false; error: string };

export const decideAdmissionApplicationServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; applicationId: string; decision: "accept" | "reject" }) => input)
  .handler(async ({ data }): Promise<DecideResult> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();

    // Load the application, scoped to the caller's school.
    const { data: app, error: appErr } = await sb
      .from("admissions_applications")
      .select("id, school_id, child_first_name, child_last_name, class_id, class_name, status")
      .eq("id", data.applicationId)
      .maybeSingle();
    if (appErr) return { ok: false, error: appErr.message };
    if (!app || app.school_id !== data.schoolId)
      return { ok: false, error: "Application not found." };
    if (app.status !== "pending")
      return { ok: false, error: `This application has already been ${app.status}.` };

    const now = new Date().toISOString();

    if (data.decision === "reject") {
      const { error: updErr } = await sb
        .from("admissions_applications")
        .update({ status: "rejected", reviewed_at: now })
        .eq("id", app.id);
      if (updErr) return { ok: false, error: updErr.message };
      return { ok: true, status: "rejected" };
    }

    // --- Accept: create a real pupil (same flow as teacher.pupils addPupil) ---

    // Look up the class's campus_id so the pupil inherits the correct campus.
    // Also count campuses for the campus-aware admission number format.
    let classCampusId: string | null = null;
    let campusCode: string | null = null;
    let campusCount = 1;
    if (app.class_id) {
      const { data: cls } = await sb
        .from("classes")
        .select("campus_id")
        .eq("id", app.class_id)
        .maybeSingle();
      classCampusId = cls?.campus_id ?? null;
    }
    if (classCampusId) {
      const { data: campus } = await sb
        .from("campuses")
        .select("campus_code")
        .eq("id", classCampusId)
        .maybeSingle();
      campusCode = campus?.campus_code ?? null;
    }
    const { count: cCount } = await sb
      .from("campuses")
      .select("id", { count: "exact", head: true })
      .eq("school_id", data.schoolId)
      .is("archived_at", null);
    campusCount = cCount ?? 1;

    const year = new Date().getFullYear().toString().slice(2);
    const random = Math.floor(1000 + Math.random() * 8999);
    const admissionNo =
      campusCount > 1 && campusCode
        ? `SPL/${campusCode}/${year}/${random}`
        : `SPL/${year}/${random}`;

    const { data: pupil, error: pupilErr } = await sb
      .from("pupils")
      .insert({
        school_id: data.schoolId,
        first_name: app.child_first_name,
        last_name: app.child_last_name ?? null,
        admission_no: admissionNo,
        class_id: app.class_id ?? null,
        campus_id: classCampusId,
        active: true,
      })
      .select("id, admission_no")
      .single();
    if (pupilErr) return { ok: false, error: pupilErr.message };

    const { error: updErr } = await sb
      .from("admissions_applications")
      .update({ status: "accepted", pupil_id: pupil.id, reviewed_at: now })
      .eq("id", app.id);
    if (updErr) return { ok: false, error: updErr.message };

    return { ok: true, status: "accepted", admissionNo: pupil.admission_no, pupilId: pupil.id };
  });
