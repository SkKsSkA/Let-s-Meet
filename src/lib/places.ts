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

export function suggestedVenueQuery(query: string, prompt: string) {
  const knownCity = cityNames.find(([pattern]) => pattern.test(prompt));
  if (knownCity?.[0].test(query) || (!knownCity && cityNames.some(([pattern]) => pattern.test(query)))) {
    return query.trim().slice(0, VENUE_QUERY_LIMIT);
  }
  const city = knownCity?.[1] ?? "Алматы"; // qazlingua-ignore: город по умолчанию для OpenStreetMap
  const available = VENUE_QUERY_LIMIT - city.length - 2;
  return `${query.trim().slice(0, available)}, ${city}`;
}
