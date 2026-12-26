/** Client-side CSV download and print-to-PDF for simple tables. */

function csvCell(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const body = [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
  // BOM so Excel reads names and ₦ correctly.
  const blob = new Blob(["\ufeff" + body], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const esc = (s: string | number | null | undefined) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Opens the browser print dialog for a clean A4 table ("Save as PDF" works there). */
export function printTable(opts: { title: string; subtitle?: string; headers: string[]; rows: (string | number | null | undefined)[][]; rightAlign?: number[] }) {
  const right = new Set(opts.rightAlign ?? []);
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(opts.title)}</title><style>
    @page{size:A4;margin:14mm}
    body{font-family:Inter,system-ui,Arial,sans-serif;color:#1a1a2e;font-size:12px}
    h1{font-size:20px;margin:0 0 4px} p{margin:0 0 14px;color:#666}
    table{width:100%;border-collapse:collapse} th,td{padding:6px 8px;border-bottom:1px solid #ddd;text-align:left}
    th{font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#666;border-bottom:2px solid #1a1a2e}
    .r{text-align:right}
  </style></head><body><h1>${esc(opts.title)}</h1><p>${esc(opts.subtitle ?? "")}</p>
  <table><thead><tr>${opts.headers.map((h, i) => `<th class="${right.has(i) ? "r" : ""}">${esc(h)}</th>`).join("")}</tr></thead>
  <tbody>${opts.rows.map((r) => `<tr>${r.map((c, i) => `<td class="${right.has(i) ? "r" : ""}">${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></body></html>`;
  printHtml(html);
}

/**
 * Prints an HTML document. A new tab is the most reliable route on phones
 * (Chrome on Android ignores print() inside hidden frames); falls back to a frame.
 */
export function printHtml(html: string): void {
  const w = window.open("", "_blank");
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
    const go = () => {
      w.focus();
      w.print();
    };
    if (w.document.readyState === "complete") setTimeout(go, 300);
    else w.onload = () => setTimeout(go, 300);
    return;
  }
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) return;
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 60_000);
  }, 300);
}
