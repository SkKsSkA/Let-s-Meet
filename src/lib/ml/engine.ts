/**
 * ML-агент Let's meet!: фраза → готовый черновик встречи без внешнего ИИ.
 *   1. understand()  — язык, казахские буквы, поля фразы, формат встречи (ML)
 *   2. normalize*    — дата, время, числа (календарь и арифметика)
 *   3. plan()        — день, время и тип площадки с наибольшей ожидаемой явкой (ML)
 *   4. профиль формата — дресс-код, что принести, ориентир бюджета (справочник)
 */
import type { AgentDraft } from "@/lib/event-agent";
import { suggestEventDetails } from "@/lib/event-suggestions";
import { formatKind, KINDS } from "@/lib/format";
import { translate, type Locale } from "@/lib/i18n";
import { suggestedVenueQuery } from "@/lib/places";
import type { Venue } from "./features";
import { understand, type Slot } from "./nlu";
import { budgetScope, normalizeDate, normalizeTime, placeName, spanNumber, type Clock } from "./normalize";
import { plan, venueOf, type Plan } from "./planner";

/** Запросы к OpenStreetMap (Nominatim): простые категории мест по-русски. */
const VENUE_QUERY: Record<Venue, string> = {
  cafe: "кафе", // qazlingua-ignore: запрос к OpenStreetMap
  restaurant: "ресторан", // qazlingua-ignore: запрос к OpenStreetMap
  bar: "бар", // qazlingua-ignore: запрос к OpenStreetMap
  loft: "бар", // qazlingua-ignore: запрос к OpenStreetMap
  anticafe: "антикафе", // qazlingua-ignore: запрос к OpenStreetMap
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
  kind: { value: string; confidence: number };
  fields: FieldInsight[];
  unsure: Slot[];
  plan: Plan;
  /** Готовые изменения черновика для каждого альтернативного варианта (кнопка «Выбрать»). */
  patches: PlanPatch[];
};

export function mlDraft(prompt: string, locale: Locale, now: Clock): { draft: AgentDraft; insight: MlInsight } {
  const t = translate(locale);
  const u = understand(prompt);
  const kind = KINDS.find(k => k === u.kind.value) ?? KINDS[1];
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
    venue: place ? venueOf(place) : null,
  });
  const startTime = time ?? `${String(p.best.hour).padStart(2, "0")}:00`;
  const patchFor = (o: { date: string; hour: number; venue: Venue }): PlanPatch => ({
    starts_at: `${o.date}T${time && o.hour === Number(time.slice(0, 2)) ? time : `${String(o.hour).padStart(2, "0")}:00`}`,
    date_hint: o.date,
    location_name: place ? placeName(place, u.lang) : o.venue === "home" ? t("venueTypeHome") : "",
    venueSearch: place ? suggestedVenueQuery(place, prompt) : VENUE_QUERY[o.venue] ? suggestedVenueQuery(VENUE_QUERY[o.venue], prompt) : "",
  });
  const rawTitle = titleSpan?.text.trim() || formatKind(kind, locale);
  const title = (rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1)).slice(0, 80);
  const collect = COLLECT.test(u.text);

  const draft: AgentDraft = {
    kind,
    title,
    description: t("fallbackInvitation", { kind: formatKind(kind, locale).toLowerCase() }),
    ...patchFor(p.best),
    starts_at: `${p.best.date}T${startTime}`,
    address: "",
    dress_code: dressSpan ? [dressSpan.text.slice(0, 40)] : profile.dress_code,
    bring: profile.bring,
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
      kind: { value: kind, confidence: u.kind.confidence },
      fields,
      unsure: [...unsure],
      plan: p,
      patches: p.alternatives.map(patchFor),
    },
  };
}
