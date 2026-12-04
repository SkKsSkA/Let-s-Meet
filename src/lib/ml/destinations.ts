/**
 * Направления поездок и места на природе: их ищем как само место, а не как заведение в городе.
 * foreign — за пределами Казахстана: такой поиск идёт без ограничения countrycodes=kz и без «, Алматы».
 * Имена — как в OpenStreetMap (проверено на nominatim.openstreetmap.org).
 */
const destinations: [RegExp, string, boolean][] = [
  [/(?<!\p{L})(сша|америк|ақш|usa)(?!\p{L}{3})/iu, "США", true],
  [/анталь|antalya/iu, "Анталья", true],
  [/стамбул|ыстамбұл|istanbul/iu, "Стамбул", true],
  [/турци[яию](?!\p{L})|түркия|turkey|türkiye/iu, "Турция", true],
  [/дуба[йею]|dubai/iu, "Дубай", true],
  [/(?<!\p{L})(оаэ|эмират\p{L}*|uae)(?!\p{L})/iu, "ОАЭ", true],
  [/тбилиси|tbilisi/iu, "Тбилиси", true],
  [/батуми|batumi/iu, "Батуми", true],
  [/грузи[яию](?!\p{L})|georgia/iu, "Грузия", true],
  [/ташкент|tashkent/iu, "Ташкент", true],
  [/самарканд|samarkand/iu, "Самарканд", true],
  [/узбекистан|өзбекстан|uzbekistan/iu, "Узбекистан", true],
  [/иссык-?кул|ыстықкөл|issyk/iu, "Иссык-Куль", true],
  [/бишкек|bishkek/iu, "Бишкек", true],
  [/кыргызстан|киргизи|қырғыз|kyrgyz/iu, "Киргизия", true],
  [/москв|moscow/iu, "Москва", true],
  [/росси[яию](?!\p{L})|ресей|russia/iu, "Россия", true],
  [/баку|baku/iu, "Баку", true],
  [/азербайджан|әзірбайжан|azerbaijan/iu, "Азербайджан", true],
  [/египет(?!ск)|египт[еау]|мысыр|egypt/iu, "Египет", true],
  [/пхукет|phuket/iu, "Пхукет", true],
  [/таиланд|тайланд|thailand/iu, "Таиланд", true],
  [/(?<!\p{L})бали(?!\p{L})|bali/iu, "Бали", true],
  [/сеул|seoul/iu, "Сеул", true],
  [/коре[яию]|корея|korea/iu, "Южная Корея", true],
  [/токио|tokyo/iu, "Токио", true],
  [/япони[яию](?!\p{L})|жапония|japan(?!ese)/iu, "Япония", true],
  [/пекин|beijing/iu, "Пекин", true],
  [/китай(?!ск)|китае|қытай|china/iu, "Китай", true],
  [/париж|paris/iu, "Париж", true],
  [/прага|праге|prague/iu, "Прага", true],
  [/итали[яию](?!\p{L})|italy/iu, "Италия", true],
  [/испани[яию](?!\p{L})|spain/iu, "Испания", true],
  [/франци[яию](?!\p{L})|france/iu, "Франция", true],
  [/германи[яию](?!\p{L})|germany/iu, "Германия", true],
  [/европ[аеуы](?!\p{L})|еуропа|europe(?!an)/iu, "Европа", true],
  [/вьетнам(?!ск)|vietnam(?!ese)/iu, "Вьетнам", true],
  [/мальдив|maldives/iu, "Мальдивы", true],
  [/шымбулак|чимбулак|shymbulak/iu, "Шымбулак", false],
  [/медеу|medeu/iu, "Медеу", false],
  [/кок-?жайля|көкжайлау|kok-?zhailau/iu, "Кок-Жайляу", false],
  [/(?<!\p{L})бао(?!\p{L})|большое алматинское|үлкен алматы көл/iu, "Большое Алматинское озеро", false],
  [/кок-?тобе|көктөбе|kok-?tobe/iu, "Кок-Тобе", false],
  [/кольсай|көлсай|kolsai/iu, "Кольсайские озёра", false],
  [/чарын|шарын|charyn/iu, "Чарынский каньон", false],
  [/боровое|бурабай|burabay/iu, "Бурабай", false],
  [/капчага|қапшағай|kapchagay|kapshagay/iu, "Капчагайское водохранилище", false],
  [/алаколь|алакөл|alakol/iu, "Алаколь", false],
  [/тургень|түрген|turgen/iu, "Тургень", false],
];

/** Направление поездки или место на природе из текста: «отдых в Турции» → Турция (за рубежом). */
export function findDestination(text: string): { name: string; foreign: boolean } | null {
  const hit = destinations.find(([pattern]) => pattern.test(text));
  return hit ? { name: hit[1], foreign: hit[2] } : null;
}
