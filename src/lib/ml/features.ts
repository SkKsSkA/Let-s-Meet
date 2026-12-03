/**
 * Признаки для ML-моделей. Это зеркало ml/textproc.py: обучение идёт в Python,
 * а сайт считает те же признаки здесь. Менять только вместе с textproc.py —
 * совпадение проверяет тест scripts/ml.test.mjs.
 */
import lexiconJson from "./models/lexicon.json";

export type Features = Record<string, number>;

const lexicon = lexiconJson as Record<string, string[]>;
const LEX_SETS: [string, Set<string>][] = Object.entries(lexicon)
  .filter(([key]) => key !== "perperson")
  .map(([key, words]) => [key, new Set(words)]);

const TOKEN_RE = /\d{1,2}[:.]\d{2}(?:-\p{L}+)?|\d{1,3}(?:[  ]\d{3})+(?:-\p{L}+)?|\d+(?:-\p{L}+)?|\p{L}+(?:-\p{L}+)*|[^\s\p{L}\p{N}_]/gu;
const KK_LETTERS = /[әғқңөұүһіӘҒҚҢӨҰҮҺІ]/u;

export type Token = { text: string; start: number; end: number };

export function tokenize(text: string): Token[] {
  return [...text.matchAll(TOKEN_RE)].map(m => ({ text: m[0], start: m.index ?? 0, end: (m.index ?? 0) + m[0].length }));
}

/** Срез по символам (как в Python), а не по UTF-16. */
function cut(s: string, from: number, to?: number): string {
  const chars = Array.from(s);
  const n = chars.length;
  const a = from < 0 ? Math.max(0, n + from) : Math.min(from, n);
  const b = to === undefined ? n : to < 0 ? Math.max(0, n + to) : Math.min(to, n);
  return chars.slice(a, Math.max(a, b)).join("");
}

const isUpper = (c: string) => c !== c.toLowerCase() && c === c.toUpperCase();

export function shape(word: string): string {
  return word
    .replace(/\p{L}/gu, c => (isUpper(c) ? "X" : "x"))
    .replace(/\d/g, "d")
    .replace(/(.)\1+/gu, "$1$1");
}

function script(word: string): string {
  if (/[Ѐ-ӿ]/.test(word)) return "cyr";
  if (/[a-z]/i.test(word)) return "lat";
  if (/\d/.test(word)) return "num";
  return "sym";
}

function lexTags(word: string): string[] {
  const lw = word.toLowerCase();
  const base = lw.split("-")[0];
  return LEX_SETS.filter(([, set]) => set.has(lw) || set.has(base)).map(([key]) => key);
}

const sign = (d: number) => (d > 0 ? `+${d}` : String(d));

export function tokenFeatures(words: string[], i: number): Features {
  const w = words[i];
  const lw = w.toLowerCase();
  const f: Features = {
    b: 1,
    ["w=" + lw]: 1,
    ["sh=" + shape(w)]: 1,
    ["sc=" + script(w)]: 1,
    ["p3=" + cut(lw, 0, 3)]: 1,
    ["s2=" + cut(lw, -2)]: 1,
    ["s3=" + cut(lw, -3)]: 1,
    ["s4=" + cut(lw, -4)]: 1,
  };
  if (isUpper(Array.from(w)[0] ?? "")) f.title = 1;
  if (KK_LETTERS.test(w)) f.kk = 1;
  if (w.includes("-")) f["hy=" + lw.split("-").at(-1)] = 1;
  for (const tag of lexTags(w)) f["lex=" + tag] = 1;
  if (/^\d+$/.test(w)) {
    const n = Number(w);
    f["num=" + (n <= 24 ? "h" : n < 1000 ? "s" : "b")] = 1;
  }
  for (const d of [-2, -1, 1, 2]) {
    const j = i + d;
    if (j >= 0 && j < words.length) {
      const o = words[j].toLowerCase();
      f[`w${sign(d)}=` + o] = 1;
      f[`s3${sign(d)}=` + cut(o, -3)] = 1;
      f[`sh${sign(d)}=` + shape(words[j])] = 1;
      for (const tag of lexTags(words[j])) f[`lex${sign(d)}=` + tag] = 1;
    } else {
      f[`w${sign(d)}=<pad>`] = 1;
    }
  }
  if (i > 0) f["bg-=" + words[i - 1].toLowerCase() + "|" + lw] = 1;
  if (i + 1 < words.length) f["bg+=" + lw + "|" + words[i + 1].toLowerCase()] = 1;
  return f;
}

export function bagFeatures(text: string, from = 3, to = 5): Features {
  const words = tokenize(text).map(t => t.text.toLowerCase()).filter(w => /\p{L}/u.test(w));
  const keys = new Set<string>();
  for (const w of words) {
    keys.add("w=" + w);
    const padded = Array.from(`<${w}>`);
    for (let n = from; n <= to; n++) {
      for (let k = 0; k + n <= padded.length; k++) keys.add("c=" + padded.slice(k, k + n).join(""));
    }
  }
  for (let k = 0; k + 1 < words.length; k++) keys.add("bg=" + words[k] + "|" + words[k + 1]);
  const norm = Math.sqrt(keys.size) || 1;
  const f: Features = {};
  for (const key of keys) f[key] = 1 / norm;
  return f;
}

// ── Казахские буквы ──
export const STRIP: Record<string, string> = { ә: "а", ғ: "г", қ: "к", ң: "н", ө: "о", ұ: "у", ү: "у", һ: "х", і: "и" };

export function stripKk(text: string): string {
  return Array.from(text).map(c => {
    const low = c.toLowerCase();
    const r = STRIP[low];
    return r ? (c !== low ? r.toUpperCase() : r) : c;
  }).join("");
}

export function charFeatures(word: string, i: number): Features {
  const p = Array.from("^^" + word + "$$");
  const chars = Array.from(word);
  const k = i + 2;
  const f: Features = { b: 1, ["w=" + word]: 1, ["pos=" + (i === 0 ? "0" : i === chars.length - 1 ? "e" : "m")]: 1 };
  for (let d = -3; d <= 3; d++) {
    if (!d) continue;
    f[k + d >= 0 && k + d < p.length ? `c${sign(d)}=` + p[k + d] : `c${sign(d)}=#`] = 1;
  }
  f["l2=" + p.slice(k - 2, k).join("")] = 1;
  f["r2=" + p.slice(k + 1, k + 3).join("")] = 1;
  f["l3=" + p.slice(Math.max(0, k - 3), k).join("")] = 1;
  f["r3=" + p.slice(k + 1, k + 4).join("")] = 1;
  f["pre=" + chars.slice(0, i).join("")] = 1;
  f["suf=" + chars.slice(i + 1).join("")] = 1;
  f["v=" + chars.filter(c => "аеиоуыэюяё".includes(c)).join("").slice(0, 6)] = 1;
  if (chars.includes("е")) f.front_e = 1;
  if (chars.includes("ы")) f.back_y = 1;
  return f;
}

// ── Планировщик ──
export const VENUES = ["cafe", "restaurant", "bar", "loft", "anticafe", "library", "park", "nature", "coworking", "home"] as const;
export type Venue = (typeof VENUES)[number];

const hourSlot = (h: number) => (h < 12 ? "morning" : h < 17 ? "day" : h < 21 ? "evening" : "late");
const dayType = (dow: number) => (dow === 0 || dow === 6 ? "weekend" : dow === 5 ? "friday" : "weekday");
const budgetBin = (b: number) => (b <= 0 ? "0" : b <= 3000 ? "le3k" : b <= 6000 ? "le6k" : b <= 10000 ? "le10k" : "gt10k");
const sizeBin = (n: number) => (n <= 6 ? "le6" : n <= 12 ? "le12" : n <= 25 ? "le25" : "gt25");
const leadBin = (d: number) => (d <= 1 ? "0-1" : d <= 6 ? "2-6" : d <= 20 ? "7-20" : "21+");
const season = (m: number) => ([12, 1, 2].includes(m) ? "winter" : [3, 4, 5].includes(m) ? "spring" : [6, 7, 8].includes(m) ? "summer" : "autumn");

export function plannerFeatures(kind: string, dow: number, hour: number, venue: string, budget: number, guests: number, leadDays: number, month: number): Features {
  const k = "k=" + kind;
  const d = dayType(dow), h = hourSlot(hour), b = budgetBin(budget), s = season(month), z = sizeBin(guests);
  return {
    b: 1, [k]: 1, ["dow=" + dow]: 1, ["day=" + d]: 1, ["h=" + h]: 1, ["v=" + venue]: 1, ["bud=" + b]: 1,
    ["size=" + z]: 1, ["lead=" + leadBin(leadDays)]: 1, ["season=" + s]: 1,
    [k + "|day=" + d]: 1, [k + "|h=" + h]: 1, [k + "|v=" + venue]: 1, [k + "|season=" + s]: 1, [k + "|bud=" + b]: 1,
    ["v=" + venue + "|season=" + s]: 1, ["day=" + d + "|h=" + h]: 1,
  };
}
