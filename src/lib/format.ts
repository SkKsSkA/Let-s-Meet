/** Часовой пояс, в котором показываем время встреч (одинаково на сервере и в браузере). */
export const APP_TZ = "Asia/Almaty";

/** Внутренние ключи формата в базе. На экран идут только через formatKind(). */
export const KINDS = [
  "День рождения", // qazlingua-ignore: ключ в базе
  "Вечеринка", // qazlingua-ignore: ключ в базе
  "Выезд на природу", // qazlingua-ignore: ключ в базе
  "Книжный клуб", // qazlingua-ignore: ключ в базе
  "Пробежка", // qazlingua-ignore: ключ в базе
  "Настольные игры", // qazlingua-ignore: ключ в базе
  "Тимбилдинг", // qazlingua-ignore: ключ в базе
] as const;

const KIND_LABELS: Record<(typeof KINDS)[number], MessageKey> = {
  [KINDS[0]]: "kindBirthday",
  [KINDS[1]]: "kindParty",
  [KINDS[2]]: "kindOutdoors",
  [KINDS[3]]: "kindBooks",
  [KINDS[4]]: "kindRunning",
  [KINDS[5]]: "boardGames",
  [KINDS[6]]: "kindTeam",
};

export function formatKind(kind: string, locale: Locale): string {
  const known = KINDS.find((value) => value === kind);
  return known ? translate(locale)(KIND_LABELS[known]) : kind;
}

export function formatFundTitle(title: string | null, locale: Locale): string {
  return !title || title === translate("ru")("groupFund") ? translate(locale)("groupFund") : title;
}

/** Части даты по времени Алматы — через en-GB, который есть в любом браузере. */
export function almatyParts(iso: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: APP_TZ, year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (type: string) => Number(parts.find(p => p.type === type)?.value ?? 0);
  const year = get("year"), month = get("month"), day = get("day");
  return { year, month, day, hour: get("hour"), minute: get("minute"), weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay() };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** «3 желтоқсан, бейсенбі» / «Четверг, 3 декабря». */
export function formatDate(iso: string, locale: Locale): string {
  if (locale === "kk") {
    const p = almatyParts(iso);
    return `${p.day} ${KK_MONTHS[p.month - 1]}, ${KK_WEEKDAYS[p.weekday]}`;
  }
  const s = new Intl.DateTimeFormat(LOCALES[locale].intl, {
    timeZone: APP_TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(iso));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatTime(iso: string, locale: Locale): string {
  if (locale === "kk") {
    const p = almatyParts(iso);
    return `${pad(p.hour)}:${pad(p.minute)}`;
  }
  return new Intl.DateTimeFormat(LOCALES[locale].intl, {
    timeZone: APP_TZ,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatNumber(n: number, locale: Locale, maxFraction = 0): string {
  return locale === "kk" ? kkNumber(n, maxFraction) : new Intl.NumberFormat(LOCALES[locale].intl, { maximumFractionDigits: maxFraction }).format(n);
}

export function formatPercent(share: number, locale: Locale): string {
  return `${formatNumber(share * 100, locale, 1)}${locale === "ru" ? "\u00A0%" : "%"}`;
}

export function formatMoney(n: number, locale: Locale): string {
  return `${formatNumber(n, locale)} ₸`;
}

/** Для наклейки с датой: день и короткий месяц без точки («3» + «жел» / «дек» / «Dec»). */
export function formatDayMonth(iso: string, locale: Locale): { day: string; month: string } {
  const p = almatyParts(iso);
  if (locale === "kk") return { day: String(p.day), month: KK_MONTHS_SHORT[p.month - 1] };
  const month = new Intl.DateTimeFormat(LOCALES[locale].intl, { month: "short", timeZone: APP_TZ }).format(new Date(iso)).replace(".", "");
  return { day: String(p.day), month };
}

/** Дата и время для служебных страниц: «29 қараша, 17:21». */
export function formatDateTime(iso: string, locale: Locale): string {
  if (locale === "kk") {
    const p = almatyParts(iso);
    return `${p.day} ${KK_MONTHS[p.month - 1]} ${p.year}, ${pad(p.hour)}:${pad(p.minute)}`;
  }
  return new Intl.DateTimeFormat(LOCALES[locale].intl, { dateStyle: "medium", timeStyle: "short", timeZone: APP_TZ }).format(new Date(iso));
}

/** Разница в календарных днях по времени Алматы: сегодня = 0, завтра = 1. */
export function daysUntil(iso: string): number {
  const day = (d: Date) => new Date(`${d.toLocaleDateString("sv-SE", { timeZone: APP_TZ })}T00:00:00Z`).getTime();
  return Math.round((day(new Date(iso)) - day(new Date())) / 86_400_000);
}

export function daysLabel(iso: string, locale: Locale): string {
  const t = translate(locale);
  const d = daysUntil(iso);
  if (d < 0) return t("past");
  if (d === 0) return t("today");
  if (d === 1) return t("tomorrow");
  const plural = new Intl.PluralRules(LOCALES[locale].intl).select(d);
  const word = t(plural === "one" ? "dayOne" : plural === "few" ? "dayFew" : "dayMany");
  // Неразрывный пробел: число не отрывается от слова при переносе строки («2 күннен»).
  return t("inDays", { days: d, word }).replace(`${d} `, `${d}\u00A0`);
}

const TRANSLIT: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y",
  к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f",
  х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
  ә: "a", ғ: "g", қ: "k", ң: "n", ө: "o", ұ: "u", ү: "u", һ: "h", і: "i",
};

/** Читаемый адрес встречи: «den-rozhdeniya-diny-k3x9». */
export function makeSlug(title: string): string {
  const base = title
    .toLowerCase()
    .split("")
    .map((ch) => TRANSLIT[ch] ?? ch)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${base || "meet"}-${rand}`;
}

/**
 * Ссылка «Открыть на карте» в OpenStreetMap (без ключей API).
 * Есть координаты (место выбрали из поиска) — сразу метка на месте.
 * Нет — /api/map сам найдёт точку по адресу и названию и откроет карту с меткой.
 */
export function mapLink(location: string, address: string, lat?: number | null, lng?: number | null): string {
  if (lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng)) {
    return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;
  }
  return `/api/map?${new URLSearchParams({ name: location.trim(), address: address.trim() })}`;
}

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}
import { KK_MONTHS, KK_MONTHS_SHORT, KK_WEEKDAYS, kkNumber } from "@/lib/i18n/kk-calendar";
import { LOCALES, translate, type Locale, type MessageKey } from "./i18n";

