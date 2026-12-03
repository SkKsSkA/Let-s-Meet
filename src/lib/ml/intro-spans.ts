/**
 * Разметка примера фразы для интро-ролика: какие куски фразы модель «увидела»
 * как название, дату, время, гостей и дресс-код. Только для анимации на главной:
 * лёгкие регулярные выражения вместо самой модели, чтобы не грузить её веса в браузер.
 */
export type IntroSlot = "TITLE" | "DATE" | "TIME" | "GUESTS" | "DRESS";
export type IntroSpan = { text: string; slot?: IntroSlot };

const PATTERNS: [IntroSlot, RegExp][] = [
  ["DATE", /(?:в\s+)?суббот[уеа]|сенбі(?:де)?|(?:on\s+)?saturday/i],
  ["TIME", /(?:в\s+|at\s+|сағат\s+)?\d{1,2}:\d{2}(?:-де|\s?[AP]M)?/i],
  ["GUESTS", /\d+\s+(?:человек\S*|адам|guests?|people)/i],
  ["DRESS", /дресс-код\s+[^\s,.]+(?:\s+түсті)?|[^\s,.]+\s+dress\s+code/i],
];

export function introSpans(text: string): IntroSpan[] {
  const found: { start: number; end: number; slot: IntroSlot }[] = [];
  for (const [slot, re] of PATTERNS) {
    const m = re.exec(text);
    if (m && m.index !== undefined) found.push({ start: m.index, end: m.index + m[0].length, slot });
  }
  found.sort((a, b) => a.start - b.start);
  const first = found[0]?.start ?? 0;
  const title = text.slice(0, first).replace(/[\s,]+$/, "");
  if (title) found.unshift({ start: 0, end: title.length, slot: "TITLE" });

  const out: IntroSpan[] = [];
  let at = 0;
  for (const f of found) {
    if (f.start < at) continue;
    if (f.start > at) out.push({ text: text.slice(at, f.start) });
    out.push({ text: text.slice(f.start, f.end), slot: f.slot });
    at = f.end;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}
