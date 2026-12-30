/** Pure SMS helpers shared by the browser and the server. */
/** 0803... / +234803... / 234803... → 234803XXXXXXX, or null when it is not a Nigerian mobile. */
export function normalizeNgPhone(raw: string | null | undefined): string | null {
  const d = (raw ?? "").replace(/[^\d]/g, "");
  let n = d;
  if (n.startsWith("234")) n = n.slice(3);
  else if (n.startsWith("0")) n = n.slice(1);
  return /^[789][01]\d{8}$/.test(n) ? `234${n}` : null;
}

/** How many SMS parts a text uses. Plain text: 160 / 153. Unicode (e.g. ₦): 70 / 67. */
export function smsSegments(text: string): number {
  const gsm = /^[\x20-\x7e\n\r]*$/.test(text);
  const single = gsm ? 160 : 70;
  const multi = gsm ? 153 : 67;
  const len = text.length;
  if (len === 0) return 0;
  return len <= single ? 1 : Math.ceil(len / multi);
}

