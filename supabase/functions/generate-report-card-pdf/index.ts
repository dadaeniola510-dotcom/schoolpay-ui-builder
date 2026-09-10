import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { PDFDocument, StandardFonts, rgb } from "npm:pdf-lib@1.17.1";

// Generates a branded report card PDF for a published report_cards row,
// stores it in the report-card-pdfs bucket, and writes the path back to
// report_cards.pdf_url. Body: { report_card_id: string }
// NOT YET DEPLOYED — written and ready, deploy via `supabase functions deploy`
// or Lovable's Supabase integration.

const NAVY = rgb(0x12/255, 0x21/255, 0x3b/255);
const GOLD = rgb(0xb8/255, 0x93/255, 0x5b/255);
const SLATE = rgb(0x5b/255, 0x64/255, 0x72/255);

Deno.serve(async (req: Request) => {
  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const { report_card_id } = await req.json();
    if (!report_card_id) {
      return new Response(JSON.stringify({ error: "report_card_id is required" }), { status: 400 });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: reportCard, error: rcError } = await userClient
      .from("report_cards")
      .select("id, pupil_id, term, status, overall_percentage, teacher_comment, principal_comment, published_at")
      .eq("id", report_card_id)
      .single();

    if (rcError || !reportCard) {
      return new Response(JSON.stringify({ error: "Report card not found or not visible to caller" }), { status: 404 });
    }

    const admin = createClient(supabaseUrl, serviceKey);

    const { data: pupil } = await admin
      .from("pupils")
      .select("id, full_name, student_id, school_id, class_id")
      .eq("id", reportCard.pupil_id)
      .single();
    if (!pupil) return new Response(JSON.stringify({ error: "Pupil not found" }), { status: 404 });

    const { data: school } = await admin
      .from("schools")
      .select("name, address, contact_phone, contact_email")
      .eq("id", pupil.school_id)
      .single();

    const { data: scores } = await admin
      .from("report_card_scores")
      .select("subject_id, ca_score, exam_score, waec_grade, subjects(name)")
      .eq("report_card_id", report_card_id);

    const { data: traits } = await admin
      .from("trait_ratings")
      .select("rating, trait_categories(name)")
      .eq("report_card_id", report_card_id);

    const { data: attendanceRows } = await admin
      .from("attendance")
      .select("status")
      .eq("pupil_id", pupil.id);
    const attTotal = attendanceRows?.length ?? 0;
    const attPresent = attendanceRows?.filter((a: { status: string }) => a.status === "present").length ?? 0;

    const pdf = await PDFDocument.create();
    const page = pdf.addPage([595.28, 841.89]);
    const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const { width, height } = page.getSize();
    let y = height - 50;

    page.drawRectangle({ x: 0, y: height - 90, width, height: 90, color: NAVY });
    page.drawText(school?.name ?? "SchoolPay Lite School", { x: 40, y: height - 45, size: 18, font: fontBold, color: rgb(1,1,1) });
    page.drawText("Term Report Card", { x: 40, y: height - 68, size: 11, font, color: GOLD });

    y = height - 120;
    const line = (label: string, value: string) => {
      page.drawText(label, { x: 40, y, size: 9, font, color: SLATE });
      page.drawText(value, { x: 150, y, size: 10, font: fontBold, color: NAVY });
      y -= 16;
    };
    line("Pupil", pupil.full_name);
    line("Student ID", pupil.student_id ?? "-");
    line("Term", reportCard.term);
    line("Overall %", reportCard.overall_percentage != null ? `${reportCard.overall_percentage}%` : "-");
    line("Attendance", attTotal > 0 ? `${attPresent}/${attTotal} days present` : "-");

    y -= 10;
    page.drawText("Subjects", { x: 40, y, size: 12, font: fontBold, color: NAVY });
    y -= 6;
    page.drawLine({ start: { x: 40, y }, end: { x: width - 40, y }, thickness: 0.5, color: SLATE });
    y -= 16;
    page.drawText("Subject", { x: 40, y, size: 9, font: fontBold, color: SLATE });
    page.drawText("CA", { x: 280, y, size: 9, font: fontBold, color: SLATE });
    page.drawText("Exam", { x: 330, y, size: 9, font: fontBold, color: SLATE });
    page.drawText("Total", { x: 390, y, size: 9, font: fontBold, color: SLATE });
    page.drawText("Grade", { x: 450, y, size: 9, font: fontBold, color: SLATE });
    y -= 14;

    for (const s of scores ?? []) {
      const subjectName = (s as { subjects?: { name?: string } }).subjects?.name ?? "Subject";
      const ca = s.ca_score ?? 0;
      const exam = s.exam_score ?? 0;
      page.drawText(String(subjectName).slice(0, 32), { x: 40, y, size: 9, font, color: NAVY });
      page.drawText(String(ca), { x: 280, y, size: 9, font, color: NAVY });
      page.drawText(String(exam), { x: 330, y, size: 9, font, color: NAVY });
      page.drawText(String(ca + exam), { x: 390, y, size: 9, font, color: NAVY });
      page.drawText(s.waec_grade ?? "-", { x: 450, y, size: 9, font: fontBold, color: GOLD });
      y -= 14;
      if (y < 140) break;
    }

    if (traits && traits.length > 0) {
      y -= 14;
      page.drawText("Skills & Character", { x: 40, y, size: 12, font: fontBold, color: NAVY });
      y -= 16;
      for (const t of traits) {
        const name = (t as { trait_categories?: { name?: string } }).trait_categories?.name ?? "Trait";
        page.drawText(String(name), { x: 40, y, size: 9, font, color: NAVY });
        page.drawText("*".repeat(t.rating) + ".".repeat(5 - t.rating), { x: 220, y, size: 9, font, color: GOLD });
        y -= 14;
      }
    }

    y -= 14;
    if (reportCard.teacher_comment) {
      page.drawText("Teacher's Comment:", { x: 40, y, size: 9, font: fontBold, color: SLATE });
      y -= 14;
      page.drawText(reportCard.teacher_comment.slice(0, 110), { x: 40, y, size: 9, font, color: NAVY });
      y -= 20;
    }
    if (reportCard.principal_comment) {
      page.drawText("Principal's Comment:", { x: 40, y, size: 9, font: fontBold, color: SLATE });
      y -= 14;
      page.drawText(reportCard.principal_comment.slice(0, 110), { x: 40, y, size: 9, font, color: NAVY });
    }

    page.drawText(
      `${school?.contact_email ?? ""}  ${school?.contact_phone ?? ""}`.trim(),
      { x: 40, y: 40, size: 8, font, color: SLATE }
    );

    const pdfBytes = await pdf.save();
    const path = `${pupil.school_id}/${pupil.id}/${report_card_id}.pdf`;
    const { error: uploadError } = await admin.storage
      .from("report-card-pdfs")
      .upload(path, pdfBytes, { contentType: "application/pdf", upsert: true });
    if (uploadError) {
      return new Response(JSON.stringify({ error: `Upload failed: ${uploadError.message}` }), { status: 500 });
    }

    await admin.from("report_cards").update({ pdf_url: path }).eq("id", report_card_id);

    return new Response(JSON.stringify({ success: true, path }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});
