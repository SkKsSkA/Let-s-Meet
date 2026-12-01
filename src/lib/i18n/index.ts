import en from "./en";
import kk from "./kk";
import ru from "./ru";

const messages = { ru, kk, en };

/** Каталоги целиком — для проверки качества переводов (QazLingua). */
export const CATALOGS = messages;

export type Locale = keyof typeof messages;
export type MessageKey = keyof typeof ru;
export const LOCALE_COOKIE = "meet_locale";

/** label — полное название (в подсказке и панели QazLingua), short — подпись на кнопке в шапке. */
export const LOCALES = {
  ru: { label: "Русский", short: "Ру", intl: "ru-RU" },
  kk: { label: "Қазақша", short: "Қаз", intl: "kk-KZ" },
  en: { label: "English", short: "Eng", intl: "en-GB" },
} satisfies Record<Locale, { label: string; short: string; intl: string }>;

export function resolveLocale(value?: string): Locale {
  return value === "en" || value === "kk" ? value : "ru";
}

export function translate(locale: Locale) {
  return (key: MessageKey, values: Record<string, string | number> = {}) =>
    messages[locale][key].replace(/\{(\w+)\}/g, (token, name: string) => String(values[name] ?? token));
}
