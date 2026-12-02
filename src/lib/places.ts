export const VENUE_QUERY_LIMIT = 160;

export type VenuePlace = {
  id: string;
  name: string;
  address: string;
};

const cityNames: [RegExp, string][] = [
  [/алматы|алма-ата|almaty/iu, "Алматы"], // qazlingua-ignore: поисковое имя города для 2ГИС
  [/астан[аеуы]|astana|нур-султан/iu, "Астана"], // qazlingua-ignore: поисковое имя города для 2ГИС
  [/шымкент|чимкент|shymkent/iu, "Шымкент"], // qazlingua-ignore: поисковое имя города для 2ГИС
  [/караган|қараған|karagand|qaraghand/iu, "Караганда"], // qazlingua-ignore: поисковое имя города для 2ГИС
  [/актау|ақтау|aktau/iu, "Актау"], // qazlingua-ignore: поисковое имя города для 2ГИС
  [/актобе|ақтөбе|aktobe/iu, "Актобе"], // qazlingua-ignore: поисковое имя города для 2ГИС
  [/атырау|atyrau/iu, "Атырау"], // qazlingua-ignore: поисковое имя города для 2ГИС
  [/павлодар|pavlodar/iu, "Павлодар"], // qazlingua-ignore: поисковое имя города для 2ГИС
  [/костана|қостан|kostanay/iu, "Костанай"], // qazlingua-ignore: поисковое имя города для 2ГИС
  [/тараз|taraz/iu, "Тараз"], // qazlingua-ignore: поисковое имя города для 2ГИС
  [/усть-каменогорск|өскемен|oskemen/iu, "Усть-Каменогорск"], // qazlingua-ignore: поисковое имя города для 2ГИС
  [/семей|semey/iu, "Семей"], // qazlingua-ignore: поисковое имя города для 2ГИС
  [/туркестан|түркістан|turkistan/iu, "Туркестан"], // qazlingua-ignore: поисковое имя города для 2ГИС
  [/петропавл|petropavl/iu, "Петропавловск"], // qazlingua-ignore: поисковое имя города для 2ГИС
  [/уральск|орал|uralsk/iu, "Уральск"], // qazlingua-ignore: поисковое имя города для 2ГИС
  [/кызылорд|қызылорд|kyzylord/iu, "Кызылорда"], // qazlingua-ignore: поисковое имя города для 2ГИС
];

export function suggestedVenueQuery(query: string, prompt: string) {
  const knownCity = cityNames.find(([pattern]) => pattern.test(prompt));
  if (knownCity?.[0].test(query) || (!knownCity && cityNames.some(([pattern]) => pattern.test(query)))) {
    return query.trim().slice(0, VENUE_QUERY_LIMIT);
  }
  const city = knownCity?.[1] ?? "Алматы"; // qazlingua-ignore: город по умолчанию для 2ГИС
  const available = VENUE_QUERY_LIMIT - city.length - 2;
  return `${query.trim().slice(0, available)}, ${city}`;
}
