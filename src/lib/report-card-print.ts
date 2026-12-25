import type { ReportCardData } from "./report-card.server";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]!);
};

export function reportCardHtml(c: ReportCardData): string {
  const rows = c.rows
    .map(
      (r) =>
        `<tr><td>${esc(r.subject)}</td><td>${r.ca}</td><td>${r.exam}</td><td><b>${r.total}</b></td><td><b>${esc(r.grade)}</b></td><td>${esc(r.remark)}</td></tr>`,
    )
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"/><title>${esc(c.pupilName)} - ${esc(c.term)} ${esc(c.session)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: Georgia, 'Times New Roman', serif; color: #14213d; margin: 0; }
  .head { text-align: center; border-bottom: 3px double #14213d; padding-bottom: 10px; }
  .head h1 { margin: 0; font-size: 24px; letter-spacing: .5px; }
  .head p { margin: 4px 0 0; font-size: 13px; color: #555; font-family: Arial, sans-serif; }
  .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 24px; margin: 16px 0; font-family: Arial, sans-serif; font-size: 13px; }
  .meta div span { color: #777; display: inline-block; min-width: 110px; }
  table { width: 100%; border-collapse: collapse; font-family: Arial, sans-serif; font-size: 13px; }
  th { background: #14213d; color: #fff; text-align: left; padding: 7px 8px; }
  td { padding: 7px 8px; border-bottom: 1px solid #ddd; }
  .sum { display: flex; gap: 12px; margin: 16px 0; font-family: Arial, sans-serif; }
  .sum div { flex: 1; border: 1px solid #ccc; border-radius: 6px; padding: 8px 10px; font-size: 12px; color: #777; }
  .sum b { display: block; font-size: 18px; color: #14213d; margin-top: 2px; }
  .remark { margin-top: 14px; font-family: Arial, sans-serif; font-size: 13px; border: 1px solid #ccc; border-radius: 6px; padding: 10px; min-height: 48px; }
  .sig { display: flex; justify-content: space-between; margin-top: 36px; font-family: Arial, sans-serif; font-size: 12px; color: #555; }
  .sig div { border-top: 1px solid #999; padding-top: 4px; width: 40%; text-align: center; }
  .foot { margin-top: 18px; text-align: center; font-size: 10px; color: #999; font-family: Arial, sans-serif; }
</style></head><body>
  <div class="head"><h1>${esc(c.schoolName)}</h1><p>Report card · ${esc(c.term)} ${esc(c.session)}</p></div>
  <div class="meta">
    <div><span>Pupil</span>${esc(c.pupilName)}</div>
    <div><span>Student ID</span>${esc(c.admissionNo)}</div>
    <div><span>Class</span>${esc(c.className)}</div>
    <div><span>Attendance</span>${c.attendance.present} of ${c.attendance.total} days</div>
  </div>
  <table>
    <thead><tr><th>Subject</th><th>CA (${c.caMax})</th><th>Exam (${c.examMax})</th><th>Total</th><th>Grade</th><th>Remark</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="6">No scores recorded.</td></tr>'}</tbody>
  </table>
  <div class="sum">
    <div>Average<b>${c.average}%</b></div>
    <div>Position<b>${c.position ? `${ordinal(c.position)} of ${c.classSize}` : "—"}</b></div>
    <div>Subjects<b>${c.rows.length}</b></div>
  </div>
  <div class="remark"><b>Principal's remark:</b> ${esc(c.remark || "—")}</div>
  <div class="sig"><div>Class teacher</div><div>Principal</div></div>
  <p class="foot">Issued through SchoolPay Lite${c.published ? "" : " · DRAFT, not yet published"}</p>
</body></html>`;
}

/** Opens the browser's print sheet for the card. Choose "Save as PDF" to download it. */
export function printReportCard(c: ReportCardData): void {
  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  if (!doc) return;
  doc.open();
  doc.write(reportCardHtml(c));
  doc.close();
  const go = () => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => iframe.remove(), 60_000);
  };
  if (doc.readyState === "complete") setTimeout(go, 200);
  else iframe.onload = () => setTimeout(go, 200);
}
