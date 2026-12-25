/**
 * Turns pasted exam text (copied from Word / a converted PDF) into draft questions.
 * No AI and no API key: plain pattern matching.
 *
 * Understands:
 *   1. Question text            Q1) / Question 1: / 1) are fine too
 *   A. option  B) option  (c) option  — on separate lines OR all on one line
 *   Answer: B   /  Ans - B  /  Correct answer: B  — under the question
 *   An answer key at the end:  "Answers: 1-B 2-C" or "1. B  2. C"
 */
export type ParsedQuestion = {
  text: string;
  type: "mcq" | "true_false" | "short_answer";
  options: string[];
  correctIndex: number; // -1 when the paste has no answer
  marks: number;
  explanation: string;
};

const Q_START = /^\s*(?:q(?:uestion)?\s*)?(\d{1,3})\s*[.):\-]\s+(.*\S.*)$/i;
const OPT = /^\s*\(?([A-Ha-h])\s*[.):\-]\s*(.*)$/;
const ANS = /^\s*(?:correct\s+)?(?:answer|ans|key)\s*[:.\-=]?\s*\(?([A-Ha-h]|true|false)\)?\b.*$/i;
const KEY_HEAD = /^\s*(?:answers?|answer\s*key|key|marking\s*scheme)\s*[:.\-]?\s*$/i;

function splitInlineOptions(line: string): string[] | null {
  // "A. Paris B. Rome C. Berlin D. Madrid" on one line
  const re = /(?:^|\s)\(?([A-Ha-h])[.)]\s+/g;
  const hits: { idx: number; len: number; letter: string }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) hits.push({ idx: m.index, len: m[0].length, letter: m[1]!.toUpperCase() });
  if (hits.length < 2 || hits[0]!.letter !== "A") return null;
  const ordered = hits.every((h, i) => h.letter === String.fromCharCode(65 + i));
  if (!ordered) return null;
  return hits.map((h, i) => line.slice(h.idx + h.len, i + 1 < hits.length ? hits[i + 1]!.idx : undefined).trim());
}

export function parseQuestions(raw: string, defaultMarks = 1): ParsedQuestion[] {
  const lines = raw
    .replace(/\r/g, "")
    .replace(/\u00a0/g, " ")
    .split("\n")
    .map((l) => l.replace(/\s+$/g, ""));

  // 1) Split off a trailing answer key.
  let keyAt = -1;
  for (let i = lines.length - 1; i >= 0 && i > lines.length - 40; i--) {
    if (KEY_HEAD.test(lines[i]!)) {
      keyAt = i;
      break;
    }
  }
  const keyText = keyAt >= 0 ? lines.slice(keyAt + 1).join(" ") : "";
  const body = keyAt >= 0 ? lines.slice(0, keyAt) : lines;
  const key = new Map<number, string>();
  for (const m of keyText.matchAll(/(\d{1,3})\s*[.):\-=]?\s*\(?([A-Ha-h])\)?(?=\s|,|;|$)/g)) key.set(Number(m[1]), m[2]!.toUpperCase());

  type Block = { num: number; lines: string[] };
  const blocks: Block[] = [];
  let cur: Block | null = null;
  for (const line of body) {
    if (!line.trim()) {
      if (cur) cur.lines.push("");
      continue;
    }
    const q = line.match(Q_START);
    // A line like "A. text" must never start a new question; a "1." line does.
    if (q && !(OPT.test(line) && !/^\s*\d/.test(line))) {
      cur = { num: Number(q[1]), lines: [q[2]!] };
      blocks.push(cur);
    } else if (cur) {
      cur.lines.push(line.trim());
    }
  }

  const out: ParsedQuestion[] = [];
  for (const b of blocks) {
    const textLines: string[] = [];
    const options: string[] = [];
    let answerLetter = "";
    let explanation = "";
    for (const l of b.lines) {
      if (!l.trim()) continue;
      const a = l.match(ANS);
      if (a) {
        answerLetter = a[1]!.toUpperCase();
        continue;
      }
      const expl = l.match(/^\s*(?:explanation|reason|solution)\s*[:\-]\s*(.+)$/i);
      if (expl) {
        explanation = expl[1]!.trim();
        continue;
      }
      if (options.length === 0) {
        const at = l.search(/(^|\s)\(?A[.)]\s/);
        if (at >= 0) {
          const opts = splitInlineOptions(l.slice(at).trimStart());
          if (opts) {
            const head = l.slice(0, at).trim();
            if (head) textLines.push(head);
            options.push(...opts);
            continue;
          }
        }
      }
      const o = l.match(OPT);
      if (o && o[1]!.toUpperCase() === String.fromCharCode(65 + options.length)) {
        options.push(o[2]!.trim());
        continue;
      }
      if (options.length > 0) options[options.length - 1] += ` ${l.trim()}`; // wrapped option line
      else textLines.push(l.trim());
    }
    const text = textLines.join(" ").trim();
    if (!text) continue;
    const letter = answerLetter || key.get(b.num) || "";

    const tfWords = options.length === 2 && options.every((o) => /^(true|false)$/i.test(o.trim()));
    const isTf =
      tfWords || (options.length === 0 && (/^(true|false)$/i.test(letter) || /\(?\s*true\s*(\/|or)\s*false\s*\)?\s*$/i.test(text)));
    if (isTf) {
      out.push({
        text,
        type: "true_false",
        options: ["True", "False"],
        correctIndex: /^(true|a)$/i.test(letter) ? 0 : /^(false|b)$/i.test(letter) ? 1 : -1,
        marks: defaultMarks,
        explanation,
      });
    } else if (options.length >= 2) {
      const idx = letter ? letter.charCodeAt(0) - 65 : -1;
      out.push({
        text,
        type: "mcq",
        options,
        correctIndex: idx >= 0 && idx < options.length ? idx : -1,
        marks: defaultMarks,
        explanation,
      });
    } else {
      out.push({ text, type: "short_answer", options: [], correctIndex: 0, marks: defaultMarks, explanation });
    }
  }
  return out;
}
