import { NextResponse } from "next/server";
import { getLocale } from "@/lib/i18n/server";
import { searchVenues } from "@/lib/nominatim";
import { VENUE_QUERY_LIMIT } from "@/lib/places";
import { getServerSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Поиск площадок через OpenStreetMap Nominatim, без API-ключа: по типу места («bar in Алматы») и по названию. Правила Nominatim — в src/lib/nominatim.ts. */
const headers = { "Cache-Control": "private, no-store" };
const recentSearches = new Map<string, number>();
let windowEndsAt = 0;

export async function GET(request: Request) {
  const session = getServerSupabase();
  const user = session ? (await session.auth.getUser()).data.user : null;
  if (!user) return NextResponse.json({ error: "auth" }, { status: 401, headers });

  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (query.length < 2 || query.length > VENUE_QUERY_LIMIT) {
    return NextResponse.json({ error: "invalid_query" }, { status: 400, headers });
  }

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

  const result = await searchVenues(query, getLocale(), request.signal);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.error === "rate_limited" ? 429 : 502, headers });
  }
  return NextResponse.json({ places: result.places }, { headers });
}
