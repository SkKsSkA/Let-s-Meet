import "server-only";
import { siteUrl } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { findDestination } from "@/lib/ml/destinations";
import { venueTypeQuery, type VenuePlace } from "@/lib/places";

/**
 * Клиент OpenStreetMap Nominatim, общий для поиска площадок и ссылки «Открыть на карте».
 * Правила публичного Nominatim (https://operations.osmfoundation.org/policies/nominatim/):
 * не больше 1 запроса в секунду на всё приложение, приложение себя называет
 * (User-Agent и Referer), одинаковые запросы берутся из кэша, без автодополнения.
 */
const NOMINATIM = (process.env.OSM_NOMINATIM_URL?.trim() || "https://nominatim.openstreetmap.org/search").replace(/\/$/, "");
const MIN_GAP_MS = 1150; // ≥ 1100 мс с запасом на неточность таймеров
const MAX_WAIT_MS = 4000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_LIMIT = 500;

/** Общая очередь на весь процесс: время, когда можно отправить следующий запрос. */
let nextSlot = 0;
const cache = new Map<string, { at: number; places: VenuePlace[] }>();

function takeSlot(): number | null {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  if (at - now > MAX_WAIT_MS) return null;
  nextSlot = at + MIN_GAP_MS;
  return at - now;
}

function remember(key: string, places: VenuePlace[]) {
  cache.delete(key);
  cache.set(key, { at: Date.now(), places });
  while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
}

type NominatimItem = {
  lat?: unknown;
  lon?: unknown;
  osm_type?: unknown;
  osm_id?: unknown;
  name?: unknown;
  display_name?: unknown;
  address?: Record<string, unknown>;
};

const text = (value: unknown, limit: number) => (typeof value === "string" ? value.trim().slice(0, limit) : "");

function shortAddress(item: NominatimItem): string {
  const a = item.address ?? {};
  const street = text(a.road, 80) || text(a.pedestrian, 80);
  const house = text(a.house_number, 20);
  const city = text(a.city, 60) || text(a.town, 60) || text(a.village, 60);
  const parts = [street ? [street, house].filter(Boolean).join(", ") : text(a.suburb, 60), city].filter(Boolean);
  if (parts.length >= 2) return parts.join(", ").slice(0, 200);
  return text(item.display_name, 400).split(",").map(part => part.trim()).filter(Boolean).slice(1, 5).join(", ").slice(0, 200);
}

const acceptLanguage: Record<Locale, string> = { ru: "ru", kk: "kk,ru", en: "en,ru" };

export type SearchResult = { places: VenuePlace[] } | { error: "rate_limited" | "unavailable" };

export async function searchPlaces(query: string, locale: Locale, signal?: AbortSignal, limit = 6, namedOnly = false, anywhere = false): Promise<SearchResult> {
  const key = `${locale}:${limit}:${namedOnly ? "n:" : ""}${anywhere ? "w:" : ""}${query.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return { places: hit.places };

  const wait = takeSlot();
  if (wait === null) return { error: "rate_limited" };
  if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));

  const url = new URL(NOMINATIM);
  url.search = new URLSearchParams({
    q: query,
    format: "jsonv2",
    addressdetails: "1",
    ...(anywhere ? {} : { countrycodes: "kz" }),
    limit: String(limit),
    "accept-language": acceptLanguage[locale] ?? "ru",
  }).toString();
  const site = siteUrl();
  const contact = process.env.OSM_CONTACT_EMAIL?.trim();

  try {
    const upstream = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000),
      headers: {
        "User-Agent": `LetsMeet/1.0 (+${site}${contact ? `; ${contact}` : ""})`,
        Referer: site,
        Accept: "application/json",
      },
    });
    if (upstream.status === 429) return { error: "rate_limited" };
    if (!upstream.ok) return { error: "unavailable" };
    const items = await upstream.json() as NominatimItem[];
    const places: VenuePlace[] = [];
    const seen = new Set<string>();
    for (const item of Array.isArray(items) ? items : []) {
      const type = text(item.osm_type, 20);
      const osmId = typeof item.osm_id === "number" || typeof item.osm_id === "string" ? String(item.osm_id) : "";
      const id = type && osmId ? `${type}/${osmId}` : "";
      if (namedOnly && !text(item.name, 120)) continue; // по типу: безымянные парки и скамейки не нужны
      const name = text(item.name, 120) || text(item.display_name, 400).split(",")[0].trim().slice(0, 120);
      // у страны или города за рубежом нет улицы: подписываем страной («Анталья — Турция»)
      const address = shortAddress(item) || (anywhere ? text(item.address?.country, 60) || name : "");
      if (!id || !name || !address || seen.has(id)) continue;
      seen.add(id);
      const lat = Number(item.lat), lng = Number(item.lon);
      const located = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
      places.push({ id, name, address, ...(located ? { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 } : {}) });
      if (places.length === limit) break;
    }
    remember(key, places);
    return { places };
  } catch {
    return { error: "unavailable" };
  }
}

/**
 * Поиск площадок для карточки плана. «бар, Алматы» сначала ищем как тип места
 * («bar in Алматы» — так Nominatim находит именно бары), а если ничего нет или это
 * не тип — обычным текстовым поиском по названию и адресу.
 */
export async function searchVenues(query: string, locale: Locale, signal?: AbortSignal): Promise<SearchResult> {
  // «Турция», «Анталья», «Дубай» — поездка за рубеж: ищем само место по всему миру
  const destination = findDestination(query);
  if (destination?.foreign) return searchPlaces(destination.name, locale, signal, 6, false, true);
  const typed = venueTypeQuery(query);
  if (typed) {
    const byType = await searchPlaces(typed, locale, signal, 6, true);
    if ("error" in byType || byType.places.length) return byType;
  }
  return searchPlaces(query, locale, signal);
}
