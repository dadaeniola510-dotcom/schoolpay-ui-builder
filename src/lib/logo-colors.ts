/**
 * Pick a brand palette from a logo's pixels.
 *
 * `pickPalette` is pure (RGBA array in, hex colours out) so it can be tested
 * without a browser. `extractLogoPalette` is the browser wrapper that draws the
 * image to a small canvas and feeds it in. Nothing leaves the browser.
 */

export type Palette = { primary: string; secondary: string; accent: string };

const toHex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

function hsv(r: number, g: number, b: number) {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  let h = 0;
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: mx ? d / mx : 0, v: mx / 255 };
}

const dist = (a: number[], b: number[]) =>
  Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

/** Returns up to three distinct dominant colours, or null if the image has none usable. */
export function pickPalette(rgba: ArrayLike<number>): Palette | null {
  // Quantise to 4 bits per channel and count, ignoring transparent / white / black / grey pixels.
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const r = rgba[i]!, g = rgba[i + 1]!, b = rgba[i + 2]!, a = rgba[i + 3]!;
    if (a < 200) continue;
    const { s, v } = hsv(r, g, b);
    if (v > 0.93 && s < 0.12) continue; // white / paper
    if (v < 0.12) continue; // near black
    if (s < 0.18) continue; // grey
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const e = buckets.get(key);
    if (e) { e.n++; e.r += r; e.g += g; e.b += b; }
    else buckets.set(key, { n: 1, r, g, b });
  }
  const ranked = [...buckets.values()]
    .map((e) => {
      const rgb = [e.r / e.n, e.g / e.n, e.b / e.n];
      const { s } = hsv(rgb[0]!, rgb[1]!, rgb[2]!);
      return { rgb, score: e.n * (0.5 + s) };
    })
    .sort((a, b) => b.score - a.score);
  if (ranked.length === 0) return null;

  const chosen: number[][] = [];
  for (const c of ranked) {
    if (chosen.every((x) => dist(x, c.rgb) > 70)) chosen.push(c.rgb);
    if (chosen.length === 3) break;
  }
  const [p, s2, a] = chosen as [number[], number[]?, number[]?];
  const hex = (c: number[]) => toHex(c[0]!, c[1]!, c[2]!);
  // Fallbacks keep the theme coherent when a logo is single-colour.
  const darken = (c: number[], f: number) => hex(c.map((x) => x * f));
  return {
    primary: hex(p),
    secondary: s2 ? hex(s2) : darken(p, 0.7),
    accent: a ? hex(a) : s2 ? hex(s2) : darken(p, 1.25),
  };
}

/** Browser only. Resolves null if the image cannot be read. */
export function extractLogoPalette(file: Blob): Promise<Palette | null> {
  return new Promise((resolve) => {
    if (typeof document === "undefined") return resolve(null);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const size = 64;
        const scale = Math.min(1, size / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(pickPalette(ctx.getImageData(0, 0, w, h).data));
      } catch {
        resolve(null);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}
