import { NextResponse } from "next/server";
import { getLocale } from "@/lib/i18n/server";
import { VENUE_QUERY_LIMIT, type VenuePlace } from "@/lib/places";
import { getServerSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };
const recentSearches = new Map<string, number>();
let windowEndsAt = 0;

type CatalogItem = {
  id?: unknown;
  name?: unknown;
  address_name?: unknown;
  full_address_name?: unknown;
};

function catalogText(value: unknown, limit: number) {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

export async function GET(request: Request) {
  const session = getServerSupabase();
  const user = session ? (await session.auth.getUser()).data.user : null;
  if (!user) return NextResponse.json({ error: "auth" }, { status: 401, headers });

  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (query.length < 2 || query.length > VENUE_QUERY_LIMIT) {
    return NextResponse.json({ error: "invalid_query" }, { status: 400, headers });
  }

  const key = process.env.DGIS_PLACES_API_KEY?.trim();
  if (!key) return NextResponse.json({ error: "not_configured" }, { status: 503, headers });

  const now = Date.now();
  if (now >= windowEndsAt) {
    recentSearches.clear();
    windowEndsAt = now + 60_000;
  }
  const searches = recentSearches.get(user.id) ?? 0;
  if (searches >= 12) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429, headers });
  }
  recentSearches.set(user.id, searches + 1);

  const url = new URL("https://catalog.api.2gis.com/3.0/items");
  url.search = new URLSearchParams({
    key,
    q: query,
    locale: getLocale() === "kk" ? "kk_KZ" : "ru_KZ",
    type: "branch,attraction",
    fields: "items.full_address_name",
    page_size: "6",
  }).toString();

  try {
    const upstream = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(6500)]),
    });
    const payload = await upstream.json() as {
      meta?: { code?: number; error?: { type?: string } };
      result?: { items?: CatalogItem[] };
    };
    if (payload.meta?.error?.type === "itemNotFound") {
      return NextResponse.json({ places: [] }, { headers });
    }
    if (!upstream.ok || payload.meta?.code !== 200) {
      return NextResponse.json({ error: "unavailable" }, { status: 502, headers });
    }
    const places: VenuePlace[] = [];
    const seen = new Set<string>();
    for (const item of payload.result?.items ?? []) {
      const id = catalogText(item.id, 120);
      const name = catalogText(item.name, 120);
      const address = catalogText(item.full_address_name, 200) || catalogText(item.address_name, 200);
      if (!id || !name || !address || seen.has(id)) continue;
      seen.add(id);
      places.push({ id, name, address });
      if (places.length === 6) break;
    }
    return NextResponse.json({ places }, { headers });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 502, headers });
  }
}
