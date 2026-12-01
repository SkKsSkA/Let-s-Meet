import { NextResponse } from "next/server";
import { isAnalyticsOwner } from "@/lib/owner-analytics";
import { isMessageKey, listReviews, pendingPatch, recheck, suggestFix } from "@/lib/qazlingua/server";
import { CATALOGS } from "@/lib/i18n";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getServerSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

async function owner() {
  const db = getServerSupabase();
  const user = db ? (await db.auth.getUser()).data.user : null;
  return user && isAnalyticsOwner(user) ? user : null;
}

/** Патч одобренных правок для `npm run i18n:apply`. */
export async function GET() {
  const user = await owner();
  if (!user) return NextResponse.json({ error: "forbidden" }, { status: 403, headers });
  const reviews = await listReviews(user);
  if (!reviews) return NextResponse.json({ error: "unavailable" }, { status: 503, headers });
  return new NextResponse(`${JSON.stringify(pendingPatch(reviews), null, 2)}\n`, {
    headers: {
      ...headers,
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="qazlingua-patch-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}

export async function POST(request: Request) {
  const user = await owner();
  if (!user) return NextResponse.json({ error: "forbidden" }, { status: 403, headers });

  let body: { action?: unknown; locale?: unknown; key?: unknown; text?: unknown; source?: unknown; status?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400, headers });
  }
  const { locale } = body;
  if (!isMessageKey(locale, body.key)) return NextResponse.json({ error: "bad_key" }, { status: 400, headers });
  const key = body.key as string;

  if (body.action === "suggest") {
    const result = await suggestFix(locale, key);
    if (result === "no_key") return NextResponse.json({ error: "no_gemini" }, { status: 503, headers });
    if (!result) return NextResponse.json({ error: "failed" }, { status: 502, headers });
    // Ответ модели не принимается на веру: прогоняем через те же правила.
    return NextResponse.json({ ...result, issues: recheck(locale, key, result.text) }, { headers });
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text || text.length > 2000) return NextResponse.json({ error: "bad_text" }, { status: 400, headers });

  if (body.action === "recheck") {
    return NextResponse.json({ issues: recheck(locale, key, text) }, { headers });
  }

  if (body.action === "review") {
    const status = body.status === "rejected" ? "rejected" : "approved";
    const source = body.source === "gemini" || body.source === "auto" ? body.source : "manual";
    const before = (CATALOGS[locale] as Record<string, string>)[key];
    const rules = [...new Set(recheck(locale, key, before).map(i => i.rule))];
    const db = getAdminSupabase();
    if (!db) return NextResponse.json({ error: "unavailable" }, { status: 503, headers });
    const { error } = await db.from("localization_reviews").insert({
      locale, message_key: key, before_text: before, after_text: text, rules, source, status, reviewer_id: user.id,
    });
    if (error) return NextResponse.json({ error: "save_failed" }, { status: 502, headers });
    return NextResponse.json({ ok: true }, { headers });
  }

  return NextResponse.json({ error: "bad_action" }, { status: 400, headers });
}
