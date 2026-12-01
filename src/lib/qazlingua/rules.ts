/**
 * QazLingua · Translation Quality Checker.
 * Чистые функции без зависимостей: работают и в CLI (CI), и на странице владельца.
 */
import { GLOSSARY, LOANWORDS, type GlossaryTerm } from "./glossary";

export type Severity = "error" | "warning" | "info";
export type CatalogLocale = "ru" | "kk" | "en";
export type Catalog = Record<string, string>;

export interface Issue {
  rule: RuleId;
  severity: Severity;
  locale: CatalogLocale;
  key?: string;
  file?: string;
  line?: number;
  text?: string;
  /** Подробность для сообщения: найденный фрагмент, ожидаемый термин и т. п. */
  detail?: string;
  /** Автоматически вычисленное исправление, если оно однозначно. */
  fix?: string;
  termId?: string;
}

export const RULES = {
  QL001: { severity: "error", title: { ru: "Нет перевода ключа", kk: "Кілттің аудармасы жоқ", en: "Missing key" } },
  QL002: { severity: "warning", title: { ru: "Лишний ключ", kk: "Артық кілт", en: "Unknown key" } },
  QL003: { severity: "error", title: { ru: "Пустой перевод", kk: "Бос аударма", en: "Empty translation" } },
  QL004: { severity: "error", title: { ru: "Не совпадают переменные {…}", kk: "{…} айнымалылары сәйкес емес", en: "Placeholder mismatch" } },
  QL005: { severity: "warning", title: { ru: "Строка не переведена", kk: "Жол аударылмаған", en: "Untranslated (same as RU)" } },
  QL006: { severity: "error", title: { ru: "Русские слова в казахском тексте", kk: "Қазақша мәтінде орысша сөздер", en: "Russian words in Kazakh text" } },
  QL007: { severity: "info", title: { ru: "Нет казахских букв в длинной строке", kk: "Ұзын жолда қазақ әріптері жоқ", en: "No Kazakh-specific letters" } },
  QL008: { severity: "error", title: { ru: "Смешение латиницы и кириллицы в слове", kk: "Бір сөзде латын мен кирилл аралас", en: "Mixed scripts in a word" } },
  QL009: { severity: "error", title: { ru: "Русский формат даты", kk: "Күннің орысша форматы", en: "Russian date format" } },
  QL010: { severity: "warning", title: { ru: "Кавычки не «ёлочки»", kk: "Тырнақша «» емес", en: "Use «» quotes" } },
  QL011: { severity: "warning", title: { ru: "Разная пунктуация на стыке строк", kk: "Жол шекарасындағы тыныс белгілері әртүрлі", en: "Boundary punctuation differs" } },
  QL012: { severity: "error", title: { ru: "Запрещённый вариант термина", kk: "Терминнің тыйым салынған нұсқасы", en: "Forbidden term variant" } },
  QL013: { severity: "warning", title: { ru: "Термин переведён не по глоссарию", kk: "Термин глоссарий бойынша аударылмаған", en: "Glossary term not used" } },
  QL014: { severity: "warning", title: { ru: "Типографика", kk: "Типографика", en: "Typography" } },
  QL015: { severity: "error", title: { ru: "Текст интерфейса в коде мимо t()", kk: "Интерфейс мәтіні t()-сыз кодта", en: "Hardcoded UI string" } },
  QL016: { severity: "warning", title: { ru: "Одна русская строка — разные переводы", kk: "Бір орысша жол — әртүрлі аударма", en: "Inconsistent translation" } },
  QL017: { severity: "warning", title: { ru: "Обращение на «вы» — сайт говорит на «ты»", kk: "«Сіз» деп сөйлеу — сайт «сен» деп сөйлейді", en: "Formal address (site uses informal)" } },
} as const satisfies Record<string, { severity: Severity; title: Record<CatalogLocale, string> }>;

export type RuleId = keyof typeof RULES;

export interface CheckConfig {
  /** Ключи, где в переводе можно опустить переменную (например, {word} — русское склонение). */
  optionalPlaceholders?: Record<string, string[]>;
  /** Ключи, которым разрешено совпадать с русским текстом (бренды, коды). */
  allowSame?: string[];
  /** Исключения глоссария: ключ → id терминов, с причиной в комментарии конфига. */
  glossaryExceptions?: Record<string, string[]>;
}

const KAZAKH_LETTERS = /[әғқңөұүһіӘҒҚҢӨҰҮҺІ]/u;
const CYR = /\p{Script=Cyrillic}/u;
const LAT = /\p{Script=Latin}/u;
const PLACEHOLDER = /\{(\w+)\}/g;

/** Служебные слова, которых не бывает в казахском тексте (омографы вроде «мен», «сен» сюда не входят). */
const RUSSIAN_WORDS = new Set([
  "и", "в", "во", "на", "для", "что", "это", "по", "с", "со", "к", "ко", "из", "или", "как", "все", "всё",
  "ещё", "уже", "только", "пожалуйста", "будь", "твой", "твоя", "твоё", "если", "чтобы", "когда", "где", "кто",
  "нет", "до", "за", "при", "без", "через", "после", "перед", "она", "они", "мы", "вы", "ты",
  "я", "его", "её", "их", "этот", "эта", "эти", "тоже", "очень", "можно", "нужно", "надо", "будет", "есть",
]);

const RU_WEEKDAY = /(^|[^\p{L}])(Пн|Вт|Чт|Пт|Сб|Вс)(?=[,.\s]|$)/u;
const RU_MONTH = /(^|[^\p{L}])(январ|феврал|апрел|июн|июл|август|сентябр|октябр|ноябр|декабр|ОКТ|НОЯ|ДЕК|ЯНВ|ФЕВ|АПР|СЕН)\p{L}*/u;

export function placeholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER)].map(m => m[1]).sort();
}

function words(text: string): string[] {
  return text.replace(PLACEHOLDER, " ").split(/[^\p{L}\p{M}\-]+/u).filter(Boolean);
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Основа совпадает с началом слова; «$» в конце — слово целиком. */
export function stemRegex(stem: string): RegExp {
  const whole = stem.endsWith("$");
  const body = escapeRe((whole ? stem.slice(0, -1) : stem).toLowerCase());
  return new RegExp(`(^|[^\\p{L}])${body}${whole ? "(?![\\p{L}])" : ""}`, "u");
}

/**
 * Казахское чередование согласных на стыке с аффиксом: жауап → жауабың, қонақ → қонағы,
 * кітап → кітабы, тілек → тілегі. Основа «жауап» должна находить и «жауаб…».
 */
export function kazakhVariants(stem: string): string[] {
  const alternation: Record<string, string> = { п: "б", қ: "ғ", к: "г" };
  const whole = stem.endsWith("$");
  const body = whole ? stem.slice(0, -1) : stem;
  const last = body.at(-1) ?? "";
  return alternation[last] && !whole ? [stem, body.slice(0, -1) + alternation[last]] : [stem];
}

export function hasStem(text: string, stems: readonly string[] = [], kazakh = false): boolean {
  const lower = text.toLowerCase();
  const all = kazakh ? stems.flatMap(kazakhVariants) : stems;
  return all.some(stem => stemRegex(stem).test(lower));
}

function phraseRegex(phrase: string) {
  return new RegExp(`(^|[^\\p{L}])${escapeRe(phrase.toLowerCase())}(?![\\p{L}])`, "u");
}

/** Правила, которые смотрят на один текст: используются и для каталогов, и для данных в коде. */
export function checkText(text: string, locale: CatalogLocale, at: Pick<Issue, "key" | "file" | "line">): Issue[] {
  const out: Issue[] = [];
  const push = (rule: RuleId, extra: Partial<Issue> = {}) =>
    out.push({ rule, severity: RULES[rule].severity, locale, text, ...at, ...extra });

  // QL008 — латиница и кириллица в одном слове: «Kaspiде», латинская «i» вместо «і».
  for (const word of text.split(/[^\p{L}\p{M}]+/u)) {
    if (word && CYR.test(word) && LAT.test(word)) {
      const fixed = word.replace(/^(\p{Script=Latin}+)(\p{Script=Cyrillic}+)$/u, "$1-$2");
      push("QL008", { detail: word, fix: fixed !== word ? fixed : undefined });
    }
  }

  // QL014 — типографика.
  const typo: [RegExp, string][] = [
    [/ {2,}/, "двойной пробел"],
    [/ [,.:;!?…](?!\d)/, "пробел перед знаком"],
    [/\.\.\./, "три точки вместо «…»"],
    [/(?<=\p{L}) - (?=\p{L})/u, "дефис вместо тире"],
  ];
  for (const [re, detail] of typo) if (re.test(text)) push("QL014", { detail });

  // QL010 — прямые кавычки вокруг слов.
  if (locale !== "en" && /"[^"]+"|“[^”]+”|„[^“]+“/u.test(text)) push("QL010", { detail: "\"…\" → «…»" });

  // QL017 — тон: весь сайт обращается на «сен». В казахском «сіз» однозначно вежливое
  // (множественное «вы» — «сендер»), а в русском «вас» бывает просто множественным, поэтому только kk.
  const formalWords = locale === "kk" ? text.split(/[^\p{L}]+/u).filter(w => /^сіз/iu.test(w)) : [];
  if (formalWords.length) push("QL017", { detail: [...new Set(formalWords)].join(", ") });

  if (locale === "kk") {
    // QL006 — русские служебные слова.
    // Одиночная заглавная буква — инициал («Данияр С.»), не предлог.
    const found = words(text).filter(w => RUSSIAN_WORDS.has(w.toLowerCase()) && !/^\p{Lu}$/u.test(w));
    if (found.length) push("QL006", { detail: [...new Set(found)].join(", ") });

    // QL009 — русские сокращения дней недели и названия месяцев.
    const day = text.match(RU_WEEKDAY);
    const month = text.match(RU_MONTH);
    if (day || month) {
      const map: Record<string, string> = { Пн: "Дс", Вт: "Сс", Чт: "Бс", Пт: "Жм", Сб: "Сн", Вс: "Жс" };
      push("QL009", {
        detail: (day?.[2] ?? month?.[0].trim()) as string,
        fix: day ? text.replace(RU_WEEKDAY, (_m, pre: string, d: string) => `${pre}${map[d]}`) : undefined,
      });
    }

    // QL007 — длинная строка без единой казахской буквы.
    const letters = words(text).join("");
    if (letters.length >= 40 && CYR.test(letters) && !KAZAKH_LETTERS.test(letters)) push("QL007");
  }
  return out;
}

function boundary(text: string) {
  return { lead: /^\s/.test(text), trail: /\s$/.test(text), colon: /:\s*$/.test(text) };
}

export interface CheckInput {
  catalogs: Record<CatalogLocale, Catalog>;
  config?: CheckConfig;
  glossary?: readonly GlossaryTerm[];
}

export function checkCatalogs({ catalogs, config = {}, glossary = GLOSSARY }: CheckInput): Issue[] {
  const source = catalogs.ru;
  const keys = Object.keys(source);
  const issues: Issue[] = [];
  const add = (issue: Omit<Issue, "severity"> & { severity?: Severity }) =>
    issues.push({ severity: RULES[issue.rule].severity, ...issue } as Issue);

  for (const key of keys) issues.push(...checkText(source[key], "ru", { key }).filter(i => i.rule !== "QL007"));

  for (const locale of ["kk", "en"] as const) {
    const target = catalogs[locale];
    for (const key of Object.keys(target)) if (!(key in source)) add({ rule: "QL002", locale, key });

    for (const key of keys) {
      const ru = source[key];
      const text = target[key];
      if (text === undefined) { add({ rule: "QL001", locale, key, text: ru }); continue; }
      if (!text.trim()) { add({ rule: "QL003", locale, key, text }); continue; }

      // QL004 — переменные.
      const want = placeholders(ru);
      const have = placeholders(text);
      const optional = config.optionalPlaceholders?.[key] ?? [];
      const missing = want.filter(p => !have.includes(p) && !optional.includes(p));
      const extra = have.filter(p => !want.includes(p));
      if (missing.length || extra.length) {
        add({
          rule: "QL004", locale, key, text,
          detail: [missing.length ? `нет: {${missing.join("}, {")}}` : "", extra.length ? `лишние: {${extra.join("}, {")}}` : ""].filter(Boolean).join("; "),
        });
      }

      // QL005 — не переведено.
      const same = text.trim() === ru.trim() && /\p{L}{3}/u.test(text);
      const isLoan = LOANWORDS.includes(text.trim().toLowerCase());
      if (same && !isLoan && !config.allowSame?.includes(key)) add({ rule: "QL005", locale, key, text });
      if (locale === "en" && CYR.test(text.replace(PLACEHOLDER, ""))) add({ rule: "QL006", locale, key, text, detail: "кириллица в EN" });

      // QL011 — пробелы и двоеточие на стыке: строки склеиваются в JSX.
      const a = boundary(ru);
      const b = boundary(text);
      if (a.lead !== b.lead || a.trail !== b.trail) add({ rule: "QL011", locale, key, text, detail: "пробел в начале/конце" });
      else if (a.colon !== b.colon) add({ rule: "QL011", locale, key, text, detail: a.colon ? "в RU строка кончается «:», дальше подставляется текст" : "лишнее «:» в конце" });

      issues.push(...checkText(text, locale, { key }));

      if (locale !== "kk") continue;
      // QL012 / QL013 — глоссарий.
      const skip = config.glossaryExceptions?.[key] ?? [];
      for (const t of glossary) {
        if (skip.includes(t.id)) continue;
        const bad = t.forbidden?.find(f => phraseRegex(f.replace(/[,.]$/, "")).test(text.toLowerCase()) && (!f.endsWith(",") || text.includes(f)));
        if (bad) {
          add({ rule: "QL012", locale, key, text, termId: t.id, detail: `«${bad}» → «${t.kk}»` });
          continue;
        }
        if (t.enforce && hasStem(ru, t.ruStems) && !hasStem(text, t.kkStems, true)) {
          add({ rule: "QL013", locale, key, text, termId: t.id, detail: `«${t.ru}» → «${t.kk}»` });
        }
      }
    }
  }

  // QL016 — одинаковая русская строка переведена по-разному.
  const byRu = new Map<string, string[]>();
  for (const key of keys) byRu.set(source[key], [...(byRu.get(source[key]) ?? []), key]);
  for (const [ru, group] of byRu) {
    if (group.length < 2) continue;
    const variants = new Set(group.map(k => catalogs.kk[k]).filter(Boolean));
    if (variants.size > 1) {
      for (const key of group) add({ rule: "QL016", locale: "kk", key, text: catalogs.kk[key], detail: `RU «${ru}»: ${[...variants].map(v => `«${v}»`).join(" / ")}` });
    }
  }
  return issues;
}

export interface LocaleSummary {
  locale: CatalogLocale;
  keys: number;
  translated: number;
  coverage: number;
  cleanKeys: number;
  quality: number;
  errors: number;
  warnings: number;
  info: number;
}

/** Считаются только замечания к каталогам (с key); замечания к коду — отдельно, см. codeSummary.
 * coverage — доля ключей с непустым собственным переводом; quality — доля ключей без ошибок и предупреждений. */
export function summarize(issues: readonly Issue[], catalogs: Record<CatalogLocale, Catalog>): LocaleSummary[] {
  const keys = Object.keys(catalogs.ru);
  return (["ru", "kk", "en"] as const).map(locale => {
    const mine = issues.filter(i => i.locale === locale && i.key);
    const untranslated = new Set(mine.filter(i => ["QL001", "QL003", "QL005"].includes(i.rule)).map(i => i.key));
    const dirty = new Set(mine.filter(i => i.severity !== "info").map(i => i.key));
    const all = mine;
    const translated = keys.length - untranslated.size;
    const cleanKeys = keys.length - dirty.size;
    return {
      locale,
      keys: keys.length,
      translated,
      coverage: round(translated / keys.length * 100),
      cleanKeys,
      quality: round(cleanKeys / keys.length * 100),
      errors: all.filter(i => i.severity === "error").length,
      warnings: all.filter(i => i.severity === "warning").length,
      info: all.filter(i => i.severity === "info").length,
    };
  });
}

function round(n: number) {
  return Math.round(n * 10) / 10;
}

/** Сводка по коду: тексты интерфейса мимо t() и проверки локализованных данных в .ts/.tsx. */
export function codeSummary(issues: readonly Issue[]) {
  const code = issues.filter(i => i.file);
  return {
    hardcoded: code.filter(i => i.rule === "QL015").length,
    errors: code.filter(i => i.severity === "error").length,
    warnings: code.filter(i => i.severity === "warning").length,
    files: new Set(code.map(i => i.file)).size,
  };
}
