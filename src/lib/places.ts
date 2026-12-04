import { findDestination } from "@/lib/ml/destinations";
export const VENUE_QUERY_LIMIT = 160;

export type VenuePlace = {
  id: string;
  name: string;
  address: string;
  /** Координаты точки из OpenStreetMap: по ним «Открыть на карте» ставит метку точно на место. */
  lat?: number;
  lng?: number;
};

const cityNames: [RegExp, string][] = [
  [/алматы|алма-ата|almaty/iu, "Алматы"], // qazlingua-ignore: поисковое имя города для OpenStreetMap
  [/астан[аеуы]|astana|нур-султан/iu, "Астана"], // qazlingua-ignore: поисковое имя города для OpenStreetMap
  [/шымкент|чимкент|shymkent/iu, "Шымкент"], // qazlingua-ignore: поисковое имя города для OpenStreetMap
  [/караган|қараған|karagand|qaraghand/iu, "Караганда"], // qazlingua-ignore: поисковое имя города для OpenStreetMap
  [/актау|ақтау|aktau/iu, "Актау"], // qazlingua-ignore: поисковое имя города для OpenStreetMap
  [/актобе|ақтөбе|aktobe/iu, "Актобе"], // qazlingua-ignore: поисковое имя города для OpenStreetMap
  [/атырау|atyrau/iu, "Атырау"], // qazlingua-ignore: поисковое имя города для OpenStreetMap
  [/павлодар|pavlodar/iu, "Павлодар"], // qazlingua-ignore: поисковое имя города для OpenStreetMap
  [/костана|қостан|kostanay/iu, "Костанай"], // qazlingua-ignore: поисковое имя города для OpenStreetMap
  [/тараз|taraz/iu, "Тараз"], // qazlingua-ignore: поисковое имя города для OpenStreetMap
  [/усть-каменогорск|өскемен|oskemen/iu, "Усть-Каменогорск"], // qazlingua-ignore: поисковое имя города для OpenStreetMap
  [/семей|semey/iu, "Семей"], // qazlingua-ignore: поисковое имя города для OpenStreetMap
  [/туркестан|түркістан|turkistan/iu, "Туркестан"], // qazlingua-ignore: поисковое имя города для OpenStreetMap
  [/петропавл|petropavl/iu, "Петропавловск"], // qazlingua-ignore: поисковое имя города для OpenStreetMap
  [/уральск|орал|uralsk/iu, "Уральск"], // qazlingua-ignore: поисковое имя города для OpenStreetMap
  [/кызылорд|қызылорд|kyzylord/iu, "Кызылорда"], // qazlingua-ignore: поисковое имя города для OpenStreetMap
];

/** Город из текста запроса (каноничное русское имя, как в OpenStreetMap name:ru), если он есть в списке. */
export function findCity(text: string): string | null {
  return cityNames.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}

/**
 * Тип места → английская фраза Nominatim («special phrase»). Nominatim ищет заведения по типу
 * только в форме «bar in Алматы»; на «бар, Алматы» с запятой он ищет слово в названиях и
 * обычные бары не находит. Здесь только типы, которые Nominatim действительно знает
 * (проверено на nominatim.openstreetmap.org); боулинг, баня, караоке, бильярд ищутся по названию,
 * антикафе в OpenStreetMap по Алматы нет совсем — вместо него ищем кафе.
 */
const VENUE_TYPES: [RegExp, string][] = [
  [/^(бар|бары|паб|пабы|сырахана|bar|bars|pub|pubs)$/u, "bar"],
  [/^(кафе|кофейня|кофейни|кофехана|cafe|cafes|coffee)$/u, "cafe"],
  [/^(ресторан|рестораны|мейрамхана|restaurant|restaurants)$/u, "restaurant"],
  [/^(парк|парки|саябақ|park|parks)$/u, "park"],
  [/^(место для пикника|пикник|пикник алаңы|picnic|picnic site)$/u, "picnic site"],
  [/^(библиотека|библиотеки|кітапхана|library)$/u, "library"],
  [/^(кинотеатр|кино|кинотеатры|cinema)$/u, "cinema"],
  [/^(театр|театры|theatre|theater)$/u, "theatre"],
  [/^(музей|музеи|мұражай|museum)$/u, "museum"],
  [/^(стадион|стадионы|stadium)$/u, "stadium"],
  [/^(каток|катки|мұз айдыны|ice rink)$/u, "ice rink"],
  [/^(бассейн|бассейны|swimming pool)$/u, "swimming pool"],
  [/^(спортивный центр|спорткомплекс|спорт орталығы|sports centre|sports center)$/u, "sports centre"],
  [/^(коворкинг|коворкинги|coworking)$/u, "coworking"],
];

/** «бар, Алматы» / «бары в Астане» / «бар» → «bar in Алматы» (или null, если это не тип места). */
export function venueTypeQuery(query: string): string | null {
  const [head, ...rest] = query.split(",").map(part => part.trim());
  const inCity = head.match(/^(.+?)\s+(?:в|во|in)\s+(.+)$/iu);
  const word = (inCity ? inCity[1] : head).toLowerCase().replace(/\s+/g, " ");
  // «в баре», «в парке», «в театре» — предложный падеж: пробуем и без «-е»
  const forms = word.endsWith("е") && word !== "кафе" ? // qazlingua-ignore: падеж слова из запроса
    [word, word.slice(0, -1)] : [word];
  const type = forms.map(form => VENUE_TYPES.find(([pattern]) => pattern.test(form))?.[1]).find(Boolean);
  if (!type) return null;
  const cityText = inCity ? inCity[2] : rest.join(", ");
  const city = findCity(cityText) ?? (cityText.trim() || "Алматы"); // qazlingua-ignore: город по умолчанию для OpenStreetMap
  return `${type} in ${city}`.slice(0, VENUE_QUERY_LIMIT);
}

export function suggestedVenueQuery(query: string, prompt: string) {
  // Поездка за рубеж: ищем само место, «Турция, Алматы» ничего не найдёт
  if (findDestination(query)?.foreign) return query.trim().slice(0, VENUE_QUERY_LIMIT);
  const knownCity = cityNames.find(([pattern]) => pattern.test(prompt));
  if (knownCity?.[0].test(query) || (!knownCity && cityNames.some(([pattern]) => pattern.test(query)))) {
    return query.trim().slice(0, VENUE_QUERY_LIMIT);
  }
  const city = knownCity?.[1] ?? "Алматы"; // qazlingua-ignore: город по умолчанию для OpenStreetMap
  const available = VENUE_QUERY_LIMIT - city.length - 2;
  return `${query.trim().slice(0, available)}, ${city}`;
}
