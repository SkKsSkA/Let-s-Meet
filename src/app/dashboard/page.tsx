import { getLocale, serverMessages } from "@/lib/i18n/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SetupNotice } from "@/components/SetupNotice";
import { COVER_BG } from "@/lib/cover";
import { daysLabel, formatDate, formatKind, formatTime } from "@/lib/format";
import { getCurrentUser, getServerSupabase } from "@/lib/supabase/server";
import { isAnalyticsOwner } from "@/lib/owner-analytics";
import type { EventRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export function generateMetadata() {
  return { title: serverMessages()("myEvents") };
}

export default async function DashboardPage() {
  const t = serverMessages();
  const locale = getLocale();
  const sb = getServerSupabase();
  if (!sb) {
    return (
      <>
        <main className="mx-auto max-w-xl px-5">
          <SetupNotice />
        </main>
      </>
    );
  }
  const auth = { user: await getCurrentUser() };
  if (!auth.user) redirect("/login?next=/dashboard");

  // Встречи вместе с ответами гостей — одним запросом к базе (раньше было два подряд)
  const { data: events } = await sb
    .from("events")
    .select("id, slug, kind, title, starts_at, location_name, cover_color, rsvps(status)")
    .eq("host_id", auth.user.id)
    .order("starts_at", { ascending: false });
  type Row = Pick<EventRow, "id" | "slug" | "kind" | "title" | "starts_at" | "location_name" | "cover_color"> & { rsvps?: { status: string }[] | null };
  const list = (events ?? []) as Row[];

  const counts: Record<string, number> = {};
  for (const e of list) counts[e.id] = (e.rsvps ?? []).filter((r) => r.status === "yes").length;

  return (
    <>
      <main className="mx-auto max-w-[90rem] px-4 pb-12 pt-8 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="h-display text-3xl">{t("myEvents")}</h1>
          <div className="flex flex-wrap gap-3">
            {isAnalyticsOwner(auth.user) && (
              <Link href="/owner" className="btn-mint">{t("ownerAnalytics")}</Link>
            )}
            <Link href="/new" className="btn-sun">
              {t("newEvent")}
            </Link>
          </div>
        </div>

        {list.length === 0 ? (
          <div className="card-pop bg-sun mt-8">
            <p className="text-lg font-semibold">{t("noEvents")}</p>
            <Link href="/new" className="btn-sun btn-big mt-5">
              {t("createEvent")}
            </Link>
          </div>
        ) : (
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {list.map((e) => (
              <li key={e.id} className="flex flex-col overflow-hidden rounded-3xl border-2 border-ink bg-violet text-ink shadow-pop transition-transform hover:-translate-y-1">
                <Link href={`/dashboard/${e.slug}`} className="flex flex-1 flex-col">
                  <div className={`border-b-2 border-ink p-5 ${COVER_BG[e.cover_color]}`}>
                    <span className="rounded-full border-2 border-ink bg-ink px-3 py-1 text-xs font-bold text-white">{formatKind(e.kind, locale)}</span>
                    <div className="h-display mt-4 line-clamp-2 text-lg leading-tight">{e.title}</div>
                  </div>
                  <div className="space-y-1 p-5 text-sm font-semibold">
                    <p>
                      {formatDate(e.starts_at, locale)} · {formatTime(e.starts_at, locale)}
                    </p>
                    <p className="font-medium">{daysLabel(e.starts_at, locale)}</p>
                    <p className="font-medium">{t("goingCount", { count: counts[e.id] ?? 0 })}</p>
                  </div>
                </Link>
                <div className="flex flex-wrap gap-2 border-t border-ink/20 px-5 py-3">
                  <Link href={`/new?edit=${e.slug}`} aria-label={t("editEventFor", { title: e.title })} className="chip bg-sun">
                    {t("editEvent")}
                  </Link>
                  <Link href={`/new?duplicate=${e.slug}`} aria-label={t("duplicateEventFor", { title: e.title })} className="chip bg-white">
                    {t("duplicateEvent")}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
