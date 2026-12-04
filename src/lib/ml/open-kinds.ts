/**
 * Открытый список форматов встреч: ML-агент не ограничен семью готовыми типами.
 *
 * Модель формата обучена на 7 готовых классах и классе «Другое» (концерт, футбол, квиз…).
 * Если модель ответила «Другое» или не уверена, формат берётся:
 *   1) из ВЫУЧЕННЫХ форматов — своих типов, которые организаторы вписывали при создании
 *      встреч (см. learnedKinds в /api/ai/draft): чем чаще тип встречается, тем выше уверенность;
 *   2) иначе — прямо из фразы: «Волейбол», «Квиз», «Мастер-класс по керамике».
 * Для дресс-кода, «что принести» и планировщика берётся ближайший из готовых форматов (basePreset).
 */
import { KINDS } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import type { Venue } from "./features";

export type LearnedKind = { kind: string; count: number };

/** Класс модели формата для занятий не из списка 7 готовых (обучен на ml/generate_requests.py → ACTIVITIES). */
export const OTHER_KIND = "Другое"; // qazlingua-ignore: имя класса модели
export type KindSource = "model" | "learned" | "phrase";

/** Ниже этой уверенности классификатора формат считаем новым и берём из фразы. */
export const NOVEL_KIND_BELOW = 0.6;
/** Выученный формат, все слова которого есть во фразе, побеждает, пока модель уверена меньше чем на 90%. */
export const LEARNED_KIND_BELOW = 0.9;

const norm = (s: string) => s.toLowerCase().replace(/ё/g, "е").trim();
const words = (s: string) => norm(s).split(/[^\p{L}\p{N}-]+/u).filter(Boolean);
/** Основа слова для русских и казахских окончаний: «волейбол» ~ «волейбола», «квиз» ~ «квизе». */
const stem = (w: string) => w.slice(0, Math.max(3, w.length - 2));

/** Самый частый выученный формат, все слова которого есть во фразе. */
export function matchLearnedKind(text: string, learned: LearnedKind[]): LearnedKind | null {
  const tokens = words(text);
  let best: LearnedKind | null = null;
  for (const item of learned) {
    const parts = words(item.kind).filter((w) => w.length >= 3);
    if (!parts.length) continue;
    const hit = parts.every((p) => tokens.some((t) => t.startsWith(stem(p))));
    if (hit && (!best || item.count > best.count || (item.count === best.count && item.kind.length > best.kind.length))) best = item;
  }
  return best;
}

/** Уверенность в выученном формате растёт с числом встреч: 2 встречи → 70%, 6+ → 90%. */
export const learnedConfidence = (count: number) => Math.min(0.9, 0.6 + 0.05 * count);

// Слова, которые не бывают названием формата: глаголы-связки и общие слова.
const FILLER = new Set([
  "давайте", "давай", "идем", "пойдем", "сходим", "собираемся", "соберемся", "устраиваем", "устроим", "организуем",
  "играем", "сыграем", "поиграем", "едем", "поедем", "хотим", "планируем", "будет", "будем", "делаем",
  "летим", "полетим", "летаем", "улетаем", "встречаем", "встретим", "провожаем", "проводим", "отдыхаем", "отдохнем",
  "ұшамыз", "демаламыз", "қарсы", "аламыз", "fly", "flying", "trip",
  "встреча", "встречу", "встречаемся", "мероприятие", "ивент", "собрание",
  "кездесу", "кездесуі", "ойнаймыз", "барамыз", "барайық", "жиналамыз", "өткіземіз", "ұйымдастырамыз", "достармен",
  "lets", "let's", "we", "are", "going", "meetup", "meeting", "event",
]);
const STOP_BEFORE = new Set(["с", "со", "в", "во", "на", "у", "к", "и", "для", "от", "до", "за", "при",
  "мен", "бен", "пен", "үшін", "және", "with", "at", "in", "on", "for", "and"]);
const LEADING = new Set(["в", "во", "на", "к", "the", "a", "an"]);

/**
 * Словарь занятий: основа слова → название формата. Основа покрывает падежи:
 * «концерт», «концерта», «концертке» → «Концерт»; «футболға» → «Футбол»; «көрмеге» → «Көрме».
 * Порядок важен: более длинные основы раньше («кинотеатр» раньше «кино»).
 */
const ACTIVITIES: [string, string][] = [
  ["кинотеатр", "Кино"], ["концерт", "Концерт"], ["футбол", "Футбол"], ["волейбол", "Волейбол"], ["баскетбол", "Баскетбол"],
  ["хоккей", "Хоккей"], ["теннис", "Теннис"], ["бадминтон", "Бадминтон"], ["падел", "Падел"], ["квиз", "Квиз"],
  ["покер", "Покер"], ["бильярд", "Бильярд"], ["боулинг", "Боулинг"], ["шахмат", "Шахматы"], ["караоке", "Караоке"],
  ["кино", "Кино"], ["театр", "Театр"], ["спектакл", "Спектакль"], ["опер", "Опера"], ["мюзикл", "Мюзикл"],
  ["стендап", "Стендап"], ["фестивал", "Фестиваль"], ["выставк", "Выставка"], ["көрме", "Көрме"], ["лекци", "Лекция"],
  ["семинар", "Семинар"], ["мастер-класс", "Мастер-класс"], ["мастер-клас", "Мастер-класс"], ["хакатон", "Хакатон"],
  ["йог", "Йога"], ["тренировк", "Тренировка"], ["жаттығу", "Жаттығу"], ["каток", "Каток"], ["катк", "Каток"],
  ["лазертаг", "Лазертаг"], ["скалодром", "Скалодром"], ["велопрогулк", "Велопрогулка"], ["велосеруен", "Велосеруен"],
  ["турнир", "Турнир"], ["матч", "Матч"], ["квест", "Квест"], ["пейнтбол", "Пейнтбол"], ["сауна", "Сауна"], ["баня", "Баня"],
];
// После этих слов уточнение «по …» входит в название: «Турнир по волейболу», «Мастер-класс по керамике»
const WITH_TOPIC = new Set(["Турнир", "Мастер-класс", "Лекция", "Семинар", "Тренировка"]);

// Казахские падежные окончания: «концертке» → «концерт» (только для слов не из словаря)
const KK_CASE = /(?:ке|ге|қа|ға|та|те|да|де|ны|ні|ды|ді|ты|ті|нан|нен|дан|ден|тан|тен|ның|нің|дың|дің|тың|тің)$/u;

/**
 * Название нового формата из фразы:
 *   1) знакомое занятие из словаря — в начальной форме («концертке барамыз» → «Концерт»);
 *   2) иначе название (метка TITLE) или первые свободные слова фразы, без глаголов и предлогов;
 *      для казахского — без падежного окончания.
 */
export function kindFromPhrase(
  tokens: { text: string }[],
  spans: { slot: string; from: number; to: number; text: string }[],
  lang = "ru",
): string | null {
  const low = tokens.map((t) => norm(t.text));
  for (let i = 0; i < low.length; i++) {
    const hit = ACTIVITIES.find(([stem]) => low[i].startsWith(stem));
    if (!hit) continue;
    let label = hit[1];
    if (WITH_TOPIC.has(label) && low[i + 1] === "по" && low[i + 2] && /^\p{L}/u.test(low[i + 2])) {
      // «по ML», «по Python» — аббревиатуры и имена оставляем как написаны, остальное строчными
      const topic = tokens[i + 2].text;
      label = `${label} по ${/^\p{Lu}/u.test(topic) && topic !== topic.charAt(0) + topic.slice(1).toLowerCase() ? topic : topic.toLowerCase()}`;
    }
    return label.slice(0, 30);
  }

  const title = spans.find((s) => s.slot === "TITLE");
  const taken = new Set<number>();
  for (const s of spans) if (s.slot !== "TITLE") for (let i = s.from; i < s.to; i++) taken.add(i);
  const source = title
    ? tokens.slice(title.from, title.to).map((t) => t.text)
    : tokens.filter((_, i) => !taken.has(i)).map((t) => t.text);
  const picked: string[] = [];
  for (const raw of source) {
    const w = norm(raw).replace(/^[^\p{L}]+|[^\p{L}\p{N}-]+$/gu, "");
    if (!w) { if (picked.length) break; continue; }
    if (!picked.length && (FILLER.has(w) || LEADING.has(w) || /^\d/.test(w))) continue;
    if (picked.length && (STOP_BEFORE.has(w) || FILLER.has(w))) break;
    if (/^\p{Lu}/u.test(raw) && picked.length) break; // имя собственное после формата: «Квиз Айгерим»
    if (/^\p{Lu}/u.test(raw) && raw !== source[0]) continue; // имя в середине фразы — не формат: «встречаем Айгерим»
    picked.push(/^\p{Lu}{2,}$/u.test(raw) ? raw : w); // аббревиатуры как написаны
    if (picked.length === 4) break;
  }
  if (lang === "kk" && picked.length) {
    const last = picked[picked.length - 1];
    if (last.length > 5) picked[picked.length - 1] = last.replace(KK_CASE, "");
  }
  const label = picked.join(" ").slice(0, 30).trim();
  if (/^\p{Lu}{2,}/u.test(label)) return label;
  if (label.length < 3) return null;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/**
 * Ближайший готовый формат для нового: для планировщика (день, время, площадка).
 * fits — подходят ли его дресс-код и «что принести»: для спорта и природы да,
 * для концерта или кино — нет (не нужны «торт» или «пледы»), поля остаются пустыми.
 */
const BASE_CUES: [RegExp, (typeof KINDS)[number], boolean][] = [
  [/волейбол|футбол|баскетбол|теннис|бадминтон|падел|хоккей|йог|спорт|трениров|жаттығу|фитнес|вело|плаван|лыж|сноуборд|скалодром|каток|катк|матч|пейнтбол|лазертаг|volleyball|football|soccer|basketball|tennis|yoga|sport|workout|bike|ski/iu, KINDS[4], true],
  [/природ|поход|гор[аыуе]|озер|пикник|кемпинг|рыбалк|табиғат|hike|camping|lake|fishing/iu, KINDS[2], true],
  [/путешеств|поездк|аэропорт|вокзал|саяхат|travel|trip|airport/iu, KINDS[2], false],
  [/шахмат|квиз|викторин|покер|мафи|бильярд|боулинг|квест|ойын|quiz|trivia|chess|poker|game/iu, KINDS[5], false],
];
export function basePresetFor(kind: string): { preset: (typeof KINDS)[number]; fits: boolean } | null {
  const hit = BASE_CUES.find(([re]) => re.test(kind));
  return hit ? { preset: hit[1], fits: hit[2] } : null;
}

/**
 * Площадка под само занятие: для боулинга — боулинг, а не площадка похожего готового формата
 * (у «Настольных игр» это антикафе). search — запрос к OpenStreetMap, проверенный на
 * nominatim.openstreetmap.org по Алматы: типы «театр», «стадион», «каток», «музей»… ищутся
 * как тип места (см. VENUE_TYPES в places.ts), «боулинг», «баня», «караоке» — по названию.
 * proxy — тип площадки для планировщика (ближайший из обученных), label — подпись в карточке.
 */
export type ActivityVenue = { search: string; label: MessageKey; proxy: Venue };
const venue = (search: string, label: MessageKey, proxy: Venue): ActivityVenue => ({ search, label, proxy });
const ACTIVITY_VENUES: [RegExp, ActivityVenue][] = [
  [/боулинг|bowling/iu, venue("боулинг", "venueTypeBowling", "bar")],
  [/кино|cinema|movie/iu, venue("кинотеатр", "venueTypeCinema", "bar")],
  [/театр|спектакл|опер[аыуе]?(?!\p{L})|мюзикл|балет|theat/iu, venue("театр", "venueTypeTheatre", "bar")],
  [/концерт|филармон|concert/iu, venue("концертный зал", "venueTypeConcertHall", "bar")],
  [/футбол|матч|football|soccer/iu, venue("стадион", "venueTypeStadium", "park")],
  [/хоккей|каток|катк|hockey|skating/iu, venue("каток", "venueTypeIceRink", "park")],
  [/теннис|tennis/iu, venue("теннис", "venueTypeSportsCentre", "park")],
  [/йог|фитнес|yoga|fitness/iu, venue("фитнес", "venueTypeSportsCentre", "park")],
  [/плаван|бассейн|swim/iu, venue("бассейн", "venueTypePool", "park")],
  [/волейбол|баскетбол|бадминтон|падел|турнир|тренировк|жаттығу|спорт|volleyball|basketball|badminton|sport|workout/iu, venue("спортивный центр", "venueTypeSportsCentre", "park")],
  [/скалодром|climbing/iu, venue("скалодром", "venueTypeClimbing", "park")],
  [/бильярд|billiard|pool table/iu, venue("бильярд", "venueTypeBilliards", "bar")],
  [/караоке|karaoke/iu, venue("караоке", "venueTypeBar", "bar")],
  [/квиз|викторин|стендап|покер|мафи|quiz|trivia|stand-?up|poker/iu, venue("бар", "venueTypeBar", "bar")],
  [/шахмат|chess/iu, venue("кафе", "venueTypeCafe", "cafe")],
  [/выставк|көрме|музей|галере|exhibit|museum|gallery/iu, venue("музей", "venueTypeMuseum", "cafe")],
  [/лекци|семинар|хакатон|мастер-клас|воркшоп|lecture|seminar|hackathon|workshop/iu, venue("коворкинг", "venueTypeCoworking", "coworking")],
  [/сауна|баня|монша|sauna|bath/iu, venue("баня", "venueTypeBath", "bar")],
  [/фестивал|велопрогул|велосеруен|пикник|festival|picnic|bike ride/iu, venue("парк", "venueTypePark", "park")],
  [/картинг|karting/iu, venue("картинг", "venueTypeFun", "park")],
  // квесты и лазертаг в OpenStreetMap почти не отмечены, но обычно они в торгово-развлекательных центрах
  [/квест|лазертаг|пейнтбол|quest|laser ?tag|paintball/iu, venue("ТРЦ", "venueTypeFun", "bar")],
  // формат с типом заведения в названии: «Китайский ресторан», «Кофейня с коллегами»
  [/ресторан|мейрамхана|restaurant/iu, venue("ресторан", "venueTypeRestaurant", "restaurant")],
  [/кафе|кофейн|кофе|cafe|coffee/iu, venue("кафе", "venueTypeCafe", "cafe")],
  [/(?<!\p{L})(бар|паб|pub|bar)(?!\p{L})/iu, venue("бар", "venueTypeBar", "bar")],
  [/парк|саябақ|park/iu, venue("парк", "venueTypePark", "park")],
];
export function activityVenueFor(kind: string): ActivityVenue | null {
  return ACTIVITY_VENUES.find(([re]) => re.test(kind))?.[1] ?? null;
}

/** Формат для поездки за рубеж: «отдых в Турции», «летим в Дубай». */
export const TRIP_KIND = "Путешествие"; // qazlingua-ignore: формат из фразы

/**
 * Места, которые не занятия: аэропорт, вокзал, горы. Площадку ищем как само место,
 * а не как заведение («аэропорт» раньше превращался в «бар, Алматы»).
 * kind — формат, если модель не уверена; null — «Выезд на природу» из готовых.
 */
export type PlaceCue = { kind: string | null; search: string; label: MessageKey; proxy: Venue };
const PLACE_CUES: [RegExp, PlaceCue][] = [
  [/аэропорт|әуежай|airport/iu, { kind: "Встреча в аэропорту", search: "аэропорт", label: "venueTypeAirport", proxy: "cafe" }],
  [/вокзал|train station|railway station/iu, { kind: "Встреча на вокзале", search: "вокзал", label: "venueTypeStation", proxy: "cafe" }],
  // «ущелье» в OpenStreetMap — горные ущелья вокруг города: Бутаковка, БАО, Кумбельсу…
  [/(?<!\p{L})(гор(?:а|ы|у|е|ах|ам|ами)?|горнолыж\p{L}*|тау(?:ға|да|дан|ды|лар\p{L}*)?|поход\p{L}*|ущель\p{L}*|хайкинг\p{L}*|треккинг\p{L}*|mountains?|hik(?:e|es|ing)|trek\p{L}*)(?!\p{L})/iu,
    { kind: null, search: "ущелье", label: "venueTypeMountains", proxy: "nature" }],
];
export function placeCueFor(text: string): PlaceCue | null {
  return PLACE_CUES.find(([re]) => re.test(text))?.[1] ?? null;
}
