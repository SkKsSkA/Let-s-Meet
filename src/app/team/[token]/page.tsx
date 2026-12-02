import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { serverMessages } from "@/lib/i18n/server";
import { getCurrentUser, getServerSupabase } from "@/lib/supabase/server";
import type { BringItemRow, RsvpRow } from "@/lib/types";
import { TeamItems } from "./TeamItems";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function TeamPage({ params }: { params: { token: string } }) {
  const { token } = params;
  if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(token)) notFound();
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/team/${token}`)}`);
  const db = getServerSupabase();
  if (!db) notFound();
  const { data } = await db.rpc("team_event", { p_token: token });
  const event = data as {
    title: string; slug: string; role: "guests" | "items"; question: string; rsvps: RsvpRow[]; items: BringItemRow[];
  } | null;
  const t = serverMessages();

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl space-y-5 px-5 pb-12 pt-8">
        {event ? (
          <>
            <h1 className="h-display text-3xl">{event.title}</h1>
            {event.role === "items" ? <TeamItems token={token} items={event.items} /> : (
              <section className="card bg-mint">
                <h2 className="h-display">{t("teamGuests")}</h2>
                {event.question && <p className="mt-2 font-semibold">{event.question}</p>}
                {event.rsvps.length ? (
                  <ul className="mt-3 divide-y divide-ink/20">
                    {event.rsvps.map(row => (
                      <li key={row.id} className="py-2">
                        <strong>{row.guest_name}</strong> · {t(row.status === "yes" ? "statusYes" : row.status === "no" ? "statusNo" : "statusMaybe")}
                        {row.guest_answer && <p className="break-words">{row.guest_answer}</p>}
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-2">{t("noReplies")}</p>}
              </section>
            )}
            <Link className="btn-dark" href={`/e/${event.slug}`}>{t("openAsGuest")}</Link>
          </>
        ) : <p className="card bg-violet">{t("teamUnavailable")}</p>}
      </main>
    </>
  );
}
