import { serverMessages } from "@/lib/i18n/server";
import { notFound, redirect } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SetupNotice } from "@/components/SetupNotice";
import { getCurrentUser, getServerSupabase } from "@/lib/supabase/server";
import { NewEventForm, type EventCopy, type EventEdit } from "./NewEventForm";

export const dynamic = "force-dynamic";
export function generateMetadata({ searchParams }: { searchParams: { edit?: string } }) {
  return { title: serverMessages()(searchParams.edit ? "editEvent" : "newEvent") };
}

export default async function NewEventPage({ searchParams }: { searchParams: { duplicate?: string | string[]; edit?: string | string[] } }) {
  const t = serverMessages();
  const sb = getServerSupabase();
  if (!sb) {
    return (
      <>
        <SiteHeader />
        <main className="mx-auto max-w-xl px-5 py-8">
          <SetupNotice />
        </main>
      </>
    );
  }
  const { duplicate, edit } = searchParams;
  if (duplicate !== undefined && edit !== undefined) notFound();
  const source = edit ?? duplicate;
  if (source !== undefined && (typeof source !== "string" || !/^[a-z0-9-]{3,80}$/.test(source))) {
    notFound();
  }

  const user = await getCurrentUser();
  if (!user) {
    const target = source ? `/new?${edit ? "edit" : "duplicate"}=${source}` : "/new";
    redirect(`/login?next=${encodeURIComponent(target)}`);
  }

  let copy: EventCopy | undefined;
  let eventEdit: EventEdit | undefined;
  if (source) {
    const { data: event } = await sb.from("events")
      .select("id,slug,starts_at,kind,title,description,agenda,guest_question,location_name,address,lat,lng,dress_code,visibility,cover_color")
      .eq("slug", source).eq("host_id", user.id).maybeSingle().throwOnError();
    if (!event) notFound();
    const { id, slug, starts_at, ...details } = event;
    if (edit) {
      eventEdit = { ...details, id, slug, starts_at };
    } else {
      const { data: items } = await sb.from("bring_items").select("label")
        .eq("event_id", id).order("created_at").order("id").throwOnError();
      copy = { ...details, bring: (items ?? []).map(item => item.label) };
    }
  }

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-md px-5 pb-12 pt-5">
        <h1 className="h-display mt-4 text-3xl leading-tight">{t(eventEdit ? "editEvent" : copy ? "duplicateEventTitle" : "newEvent")}</h1>
        {copy && <p className="mt-3">{t("duplicateEventHint")}</p>}
        <NewEventForm key={source ? `${edit ? "edit" : "duplicate"}:${source}` : "new"} copy={copy} edit={eventEdit} />
      </main>
    </>
  );
}
