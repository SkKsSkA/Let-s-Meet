/**
 * ML-агент Let's meet!: фраза → готовый черновик встречи без внешнего ИИ.
 *   1. understand()  — язык, казахские буквы, поля фразы, формат встречи (ML)
 *   2. normalize*    — дата, время, числа (календарь и арифметика)
 *   3. plan()        — день, время и тип площадки с наибольшей ожидаемой явкой (ML)
 *   4. профиль формата — дресс-код, что принести, ориентир бюджета (справочник)
 * Формат не ограничен семью готовыми: новые форматы агент берёт из фразы или
 * из выученных по встречам пользователей (см. open-kinds.ts).
 */
import type { AgentDraft } from "@/lib/event-agent";
import { suggestEventDetails } from "@/lib/event-suggestions";
import { formatKind, KINDS } from "@/lib/format";
import { translate, type Locale, type MessageKey } from "@/lib/i18n";
import { suggestedVenueQuery } from "@/lib/places";
import type { Venue } from "./features";
import { understand, type Slot } from "./nlu";
import { budgetScope, normalizeDate, normalizeTime, placeName, spanNumber, type Clock } from "./normalize";
import { plan, venueOf, type Plan } from "./planner";
import { findDestination } from "./destinations";
import { activityVenueFor, basePresetFor, placeCueFor, TRIP_KIND, kindFromPhrase, LEARNED_KIND_BELOW, OTHER_KIND, learnedConfidence, matchLearnedKind, NOVEL_KIND_BELOW, type KindSource, type LearnedKind } from "./open-kinds";

/** Запросы к OpenStreetMap (Nominatim): простые категории мест по-русски. */
const VENUE_QUERY: Record<Venue, string> = {
  cafe: "кафе", // qazlingua-ignore: запрос к OpenStreetMap
  restaurant: "ресторан", // qazlingua-ignore: запрос к OpenStreetMap
  bar: "бар", // qazlingua-ignore: запрос к OpenStreetMap
  loft: "бар", // qazlingua-ignore: запрос к OpenStreetMap
  anticafe: "кафе", // антикафе в OpenStreetMap почти не отмечены, ищем кафе
  library: "библиотека", // qazlingua-ignore: запрос к OpenStreetMap
  park: "парк", // qazlingua-ignore: запрос к OpenStreetMap
  nature: "место для пикника", // qazlingua-ignore: запрос к OpenStreetMap
  coworking: "коворкинг", // qazlingua-ignore: запрос к OpenStreetMap
  home: "",
};

const LOW_CONFIDENCE = 0.55;
const COLLECT = /скин|скиды|соб(?:рать|ер[её]м|ираем)\s+(?:деньги|по|на)|сбор\s+(?:денег|на)|ақша жина|жарна|\b(?:chip in|collect money|contributions?)\b/iu;

export type FieldInsight = { slot: Slot; text: string; confidence: number; used: boolean };
export type PlanPatch = Pick<AgentDraft, "starts_at" | "date_hint" | "location_name" | "venueSearch">;
export type MlInsight = {
  engine: "ml";
  restoredText: string | null;
  /** source: model — один из 7 готовых; learned — выучен по встречам пользователей; phrase — новый, из фразы. */
  kind: { value: string; confidence: number; source: KindSource; preset: string };
  /** Подпись площадки под само занятие (боулинг, кинотеатр…), если она известна. */
  venueLabel: MessageKey | null;
  fields: FieldInsight[];
  unsure: Slot[];
  plan: Plan;
  /** Готовые изменения черновика для каждого альтернативного варианта (кнопка «Выбрать»). */
  patches: PlanPatch[];
};

export function mlDraft(
  prompt: string, locale: Locale, now: Clock, options: { learnedKinds?: LearnedKind[] } = {},
): { draft: AgentDraft; insight: MlInsight } {
  const t = translate(locale);
  const u = understand(prompt);
  // Модель формата знает 7 готовых классов и класс «Другое» — занятия не из списка
  // (концерт, футбол, квиз). «Другое» или низкая уверенность → формат берётся из фразы.
  const other = u.kind.value === OTHER_KIND;
  const modelKind = KINDS.find(k => k === u.kind.value) ?? KINDS.find(k => u.kind.ranking.some(r => r.kind === k)) ?? KINDS[1];

  // Формат: готовый, если модель уверена; иначе выученный по встречам пользователей или новый из фразы.
  let eventKind: string = modelKind;
  let kindSource: KindSource = "model";
  let kindConfidence = u.kind.confidence;
  if (other || u.kind.confidence < LEARNED_KIND_BELOW) {
    const learned = matchLearnedKind(u.text, options.learnedKinds ?? []);
    const fromPhrase = learned || (!other && u.kind.confidence >= NOVEL_KIND_BELOW) ? null : kindFromPhrase(u.tokens, u.spans, u.lang);
    if (learned) {
      eventKind = learned.kind; kindSource = "learned"; kindConfidence = learnedConfidence(learned.count);
    } else if (fromPhrase) {
      eventKind = fromPhrase; kindSource = "phrase"; kindConfidence = other ? u.kind.confidence : 1 - u.kind.confidence;
    }
  }
  // Поездки и места, которые не занятия: «отдых в Турции», «аэропорт», «горы», «Шымбулак»
  const destination = findDestination(u.text);
  const cue = destination ? null : placeCueFor(u.text);
  if (kindSource !== "learned") {
    if (destination?.foreign) {
      eventKind = TRIP_KIND; kindSource = "phrase";
    } else if ((destination || (cue && !cue.kind)) && kindSource !== "model") {
      eventKind = KINDS[2]; kindSource = "model"; // горы и озёра — готовый «Выезд на природу»
    } else if (cue?.kind && kindSource !== "model") {
      eventKind = cue.kind; kindSource = "phrase";
    }
  }
  // Для профиля (дресс-код, вещи, бюджет) и планировщика — ближайший из готовых форматов
  const preset = KINDS.find(k => k === eventKind);
  const base = preset ? null : basePresetFor(eventKind);
  const kind = preset ?? base?.preset ?? KINDS[1];
  // Площадка — под само место («Турция», «аэропорт», «ущелье») или занятие («Боулинг» → боулинги)
  const trip = destination
    ? { search: destination.name, label: (destination.foreign ? "venueTypeTrip" : "venueTypeNature") as MessageKey, proxy: "nature" as Venue, exact: true }
    : cue ? { ...cue, exact: false } : null;
  const activity = trip ?? (kindSource === "model" ? null : activityVenueFor(eventKind));
  const span = (slot: Slot) => u.spans.find(s => s.slot === slot);
  const unsure = new Set<Slot>();
  const fields: FieldInsight[] = u.spans.map(s => ({ slot: s.slot, text: s.text, confidence: s.confidence, used: true }));
  const sure = (slot: Slot) => {
    const s = span(slot);
    if (s && s.confidence < LOW_CONFIDENCE) unsure.add(slot);
    return s;
  };

  const dateSpan = sure("DATE");
  const date = dateSpan ? normalizeDate(dateSpan.text, now) : null;
  if (dateSpan && !date) unsure.add("DATE");
  const timeSpan = sure("TIME");
  const time = timeSpan ? normalizeTime(timeSpan.text) : null;
  if (timeSpan && !time) unsure.add("TIME");
  const placeSpan = sure("PLACE");
  const place = placeSpan?.text.trim() ?? "";
  const guestsSpan = sure("GUESTS");
  const guests = guestsSpan ? spanNumber(guestsSpan.text) : null;
  const budgetSpan = sure("BUDGET");
  const budgetValue = budgetSpan ? spanNumber(budgetSpan.text) : null;
  const scope = budgetSpan ? budgetScope(u.text, { start: u.tokens[budgetSpan.from].start, end: u.tokens[budgetSpan.to - 1].end }) : null;
  const titleSpan = sure("TITLE");
  const dressSpan = sure("DRESS");

  const profile = suggestEventDetails({
    kind, title: "", description: "", starts_at: null, location_name: "", dress_code: [], bring: [], date_hint: null, address: "", fund: null,
  }, locale);
  const perGuest = budgetValue && scope === "perGuest" ? budgetValue
    : budgetValue && guests ? Math.round(budgetValue / guests)
    : profile.estimatePerGuest ?? 0;

  const p = plan({
    kind, now,
    guests: guests && guests > 0 && guests < 1000 ? guests : null,
    budget: perGuest,
    date,
    hour: time ? Number(time.slice(0, 2)) : null,
    venue: place && !trip ? venueOf(place) : activity?.proxy ?? null,
  });
  const startTime = time ?? `${String(p.best.hour).padStart(2, "0")}:00`;
  const patchFor = (o: { date: string; hour: number; venue: Venue }): PlanPatch => ({
    starts_at: `${o.date}T${time && o.hour === Number(time.slice(0, 2)) ? time : `${String(o.hour).padStart(2, "0")}:00`}`,
    date_hint: o.date,
    location_name: destination ? destination.name : place ? placeName(place, u.lang) : o.venue === "home" ? t("venueTypeHome") : "",
    venueSearch: trip?.exact ? trip.search
      : place && !trip ? suggestedVenueQuery(place, prompt)
      : activity ? suggestedVenueQuery(activity.search, prompt)
      : VENUE_QUERY[o.venue] ? suggestedVenueQuery(VENUE_QUERY[o.venue], prompt) : "",
  });
  let rawTitle = titleSpan?.text.trim() || formatKind(eventKind, locale);
  if (destination?.foreign && findDestination(rawTitle)?.name !== destination.name) rawTitle = `${rawTitle} · ${destination.name}`;
  const title = (rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1)).slice(0, 80);
  const collect = COLLECT.test(u.text);
  const profileFits = kindSource === "model" || Boolean(base?.fits);

  const draft: AgentDraft = {
    kind: eventKind,
    title,
    description: t("fallbackInvitation", { kind: formatKind(eventKind, locale).toLowerCase() }),
    ...patchFor(p.best),
    starts_at: `${p.best.date}T${startTime}`,
    address: "",
    // Для нового формата вещи и дресс-код из профиля похожего берём, только если они общие
    // (спорт, природа); для «Кино» книги и закладки не нужны — пусть организатор впишет сам.
    dress_code: dressSpan ? [dressSpan.text.slice(0, 40)] : profileFits ? profile.dress_code : [],
    bring: profileFits ? profile.bring : [],
    estimatePerGuest: perGuest,
    agenda: t("agendaDefault"),
    fund: collect ? {
      title: "",
      total: budgetValue && scope === "total" ? budgetValue : null,
      perGuest: budgetValue && scope === "perGuest" ? budgetValue : null,
      guestCount: guests,
    } : null,
  };
  return {
    draft,
    insight: {
      engine: "ml",
      restoredText: u.restored ? u.text : null,
      kind: { value: eventKind, confidence: kindConfidence, source: kindSource, preset: kind },
      venueLabel: place && !trip ? null : activity?.label ?? null,
      fields,
      unsure: [...unsure],
      plan: p,
      patches: p.alternatives.map(patchFor),
    },
  };
}
