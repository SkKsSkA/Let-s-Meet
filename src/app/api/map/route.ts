import { NextResponse } from "next/server";
import { getLocale } from "@/lib/i18n/server";
import { searchPlaces } from "@/lib/nominatim";
import { suggestedVenueQuery } from "@/lib/places";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * «Открыть на карте» для мест без координат (вписаны вручную или встреча создана раньше).
 * Находим точку через Nominatim — по адресу, по «название, адрес», по названию с городом —
 * и перенаправляем на OpenStreetMap с меткой. Если не нашли, открываем обычный поиск OSM.
 * С параметром format=json отвечает координатами { lat, lng } (или null) — для мини-карты в приглашении.
 */
const recent = new Map<string, number>();
let windowEndsAt = 0;

const pin = (lat: number, lng: number) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;
const search = (q: string) => `https://www.openstreetmap.org/search?query=${encodeURIComponent(q)}`;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const name = (params.get("name") ?? "").trim().slice(0, 120);
  const address = (params.get("address") ?? "").trim().slice(0, 200);
  const asJson = params.get("format") === "json";
  const fallback = search(address || name || "Алматы"); // qazlingua-ignore: город по умолчанию для OpenStreetMap
  // Координаты места не меняются, поэтому браузер может держать ответ сутки.
  const notFound = () => asJson
    ? NextResponse.json({ point: null }, { headers: { "Cache-Control": "private, max-age=3600" } })
    : NextResponse.redirect(fallback, 302);
  if (!name && !address) return notFound();

  // Не больше 20 переходов в минуту с одного адреса: общий лимит Nominatim бережём для всех.
  const now = Date.now();
  if (now >= windowEndsAt) {
    recent.clear();
    windowEndsAt = now + 60_000;
  }
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const count = recent.get(ip) ?? 0;
  recent.set(ip, count + 1);
  if (count >= 20) return notFound();

  const queries = [
    address && suggestedVenueQuery(address, address),
    name && address && `${name}, ${address}`,
    name && suggestedVenueQuery(name, `${name} ${address}`),
    // Без слова-категории: «Табыс, Кафе» → «Табыс, Алматы».
    name && suggestedVenueQuery(name.replace(/(?:^|[\s,])(кафе|ресторан|бар|кофейня|антикафе|лофт|клуб|cafe|restaurant|bar)(?=$|[\s,])/giu, " ").replace(/[\s,]+/g, " ").trim(), `${name} ${address}`),
  ].filter((q, i, all): q is string => Boolean(q) && all.indexOf(q) === i);

  const locale = getLocale();
  for (const q of queries) {
    const result = await searchPlaces(q, locale, request.signal, 1);
    if ("error" in result) break;
    const place = result.places[0];
    if (place?.lat != null && place.lng != null) {
      return asJson
        ? NextResponse.json({ point: { lat: place.lat, lng: place.lng } }, { headers: { "Cache-Control": "private, max-age=86400" } })
        : NextResponse.redirect(pin(place.lat, place.lng), 302);
    }
  }
  return notFound();
}
