/**
 * Перевод найденных моделью фрагментов в значения: «сенбіде» → дата, «кешкі 7-де» → 19:00,
 * «15 адам» → 15. Это арифметика календаря и чисел, а не ML: модель находит фрагмент,
 * здесь он превращается в данные для формы.
 */
import { stripKk } from "./features";

export type Clock = { date: string; dow: number; year: number };

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Порядок важен: «сенбі» — часть «дүйсенбі», «сейсенбі», «жексенбі». Сравниваем без казахских букв. */
const WEEKDAYS: [RegExp, number][] = [
  [/дуйсенби|понедельн|monday/u, 1],
  [/сейсенби|вторник|tuesday/u, 2],
  [/сарсенби|сред[ауые]|wednesday/u, 3],
  [/бейсенби|четверг|thursday/u, 4],
  [/жексенби|воскресен|sunday/u, 0],
  [/жума|пятниц|friday/u, 5],
  [/сенби|суббот|saturday|выходн|демалыс/u, 6],
];
const MONTHS: [RegExp, number][] = [
  [/январ|кантар|january/u, 1], [/феврал|акпан|february/u, 2], [/март|наурыз|march/u, 3], [/апрел|сауир|april/u, 4],
  [/(?<!\p{L})ма[йя](?!\p{L})|мамыр|(?<!\p{L})may(?!\p{L})/u, 5], [/июн|маусым|june/u, 6], [/июл|шилде|july/u, 7], [/август|тамыз|august/u, 8],
  [/сентябр|кыркуйек|september/u, 9], [/октябр|казан|october/u, 10], [/ноябр|караша|november/u, 11], [/декабр|желтоксан|december/u, 12],
];

export function normalizeDate(span: string, now: Clock): string | null {
  const s = stripKk(span.toLowerCase());
  if (/послезавтра|бурсигуни|day after tomorrow/u.test(s)) return addDays(now.date, 2);
  if (/завтра|ертен|tomorrow/u.test(s)) return addDays(now.date, 1);
  if (/сегодня|бугин|today/u.test(s)) return now.date;
  const day = s.match(/\b(\d{1,2})\b/u);
  const month = MONTHS.find(([re]) => re.test(s));
  if (day && month) {
    const d = Number(day[1]);
    const m = month[1];
    if (d < 1 || d > 31) return null;
    let iso = `${now.year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (new Date(iso + "T00:00:00Z").getUTCMonth() + 1 !== m) return null;
    if (iso < now.date) iso = `${now.year + 1}${iso.slice(4)}`;
    return iso;
  }
  const weekday = WEEKDAYS.find(([re]) => re.test(s));
  if (weekday) {
    let ahead = (weekday[1] - now.dow + 7) % 7 || 7;
    if (/следующ|келеси|next/u.test(s) && ahead < 7) ahead += 7;
    return addDays(now.date, ahead);
  }
  return null;
}

const WORD_NUMBERS: Record<string, number> = {
  один: 1, два: 2, три: 3, четыре: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, десять: 10, одиннадцать: 11, двенадцать: 12,
  бир: 1, еки: 2, уш: 3, торт: 4, бес: 5, алты: 6, жети: 7, сегиз: 8, тогыз: 9, он: 10, жиырма: 20, отыз: 30, кырык: 40, елу: 50,
  пятнадцать: 15, двадцать: 20, тридцать: 30, сорок: 40,
};

/** Число из фрагмента: цифры или слова («жиырма бес» → 25, «семь» → 7). */
export function spanNumber(span: string): number | null {
  const digits = span.replace(/[\s ]/g, "").match(/\d+/);
  if (digits) return Number(digits[0]);
  let total = 0;
  for (const w of stripKk(span.toLowerCase()).split(/[^\p{L}]+/u)) total += WORD_NUMBERS[w] ?? 0;
  return total || null;
}

export function normalizeTime(span: string): string | null {
  const s = stripKk(span.toLowerCase());
  const clock = s.match(/\b(\d{1,2})[:.](\d{2})\b/);
  let hour: number, minute = 0;
  if (clock) {
    hour = Number(clock[1]);
    minute = Number(clock[2]);
  } else if (/полдень|noon/u.test(s)) {
    hour = 12;
  } else {
    const n = spanNumber(s);
    if (n === null) return null;
    hour = n;
  }
  const evening = /вечер|кешки|кешке|ночи|pm|тустен кейин|дня(?!\p{L})/u.test(s);
  const morning = /утр|танги|танертен|am\b/u.test(s);
  if (!clock || hour < 12) {
    if (evening && hour < 12) hour += 12;
    else if (!morning && !clock && hour >= 1 && hour <= 7) hour += 12; // «в 7», «сағат 7-де» — обычно вечер
    else if (/туски/u.test(s) && hour <= 5) hour += 12;
  }
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** Бюджет на человека или на всех: смотрим на слова рядом с суммой. */
export function budgetScope(text: string, span: { start: number; end: number }): "perGuest" | "total" {
  const before = stripKk(text.slice(Math.max(0, span.start - 20), span.start).toLowerCase());
  const after = stripKk(text.slice(span.end, span.end + 20).toLowerCase());
  if (/на всех|жалпы|всего|in total/u.test(before + " " + after)) return "total";
  if (/(?:^|\s)по\s*$|ар адамнан|адам басына|бир адамга/u.test(before) || /^\s*(?:с человека|на человека|с каждого|ар адамнан|адам басына|per person)/u.test(after)) return "perGuest";
  return "perGuest";
}

/** Место для карточки встречи — в именительном падеже: «клубе Нота» → «клуб Нота», «Sweet кафесінде» → «Sweet кафесі». */
const RU_PLACE: [RegExp, string][] = [
  [/^(кафе|антикафе|караоке)$/u, "$1"], [/^(клуб|ресторан|бар|лофт|парк|офис|сад)е$/u, "$1"], [/^кофейне$/u, "кофейня"],
  [/^библиотеке$/u, "библиотека"], [/^набережной$/u, "набережная"], [/^озера$/u, "озеро"], [/^даче$/u, "дача"], [/^студии$/u, "студия"],
  [/^горах$/u, "горы"], [/^квартире$/u, "квартира"],
];
export function placeName(place: string, lang: string): string {
  const words = place.trim().split(/\s+/);
  const out = words.map((w, i) => {
    const low = w.toLowerCase();
    const ru = RU_PLACE.find(([re]) => re.test(low));
    if (ru) return low.replace(ru[0], ru[1]);
    // Казахский местный падеж в последнем слове: кафесінде → кафесі, саябағында → саябағы, үйде → үй.
    if (lang === "kk" && i === words.length - 1 && /[\u0400-\u04ff]/.test(w)) {
      return w.replace(/(сі|сы|ы|і)(нде|нда)$/u, "$1").replace(/(?<=\p{L}{2})(да|де|та|те)$/u, "");
    }
    return w;
  });
  const res = out.join(" ");
  return res.charAt(0).toUpperCase() + res.slice(1);
}
