import { serverMessages } from "@/lib/i18n/server";
import Link from "next/link";
import { KindCards } from "@/components/KindCards";
import { SiteHeader } from "@/components/SiteHeader";

export function generateMetadata() {
  return { title: serverMessages()("navFormats") };
}

/** Все форматы встреч с иллюстрациями (раньше были на главной). */
export default function FormatsPage() {
  const t = serverMessages();
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 pb-16 pt-10 sm:px-8">
        <h1 className="h-display text-[clamp(2.35rem,5.5vw,4rem)] leading-[1.05]">{t("anyEvent")}</h1>
        <p className="mb-8 mt-3 max-w-xl text-lg text-white/90">{t("occasionsDescription")}</p>
        <KindCards />
        <div className="mt-12 flex flex-wrap items-center justify-between gap-6 rounded-[36px] border-2 border-ink bg-sun p-8 text-ink shadow-pop-lg sm:p-12">
          <div className="h-display basis-[320px] text-3xl leading-tight">{t("readyToMeet")}</div>
          <Link href="/new" className="btn-dark btn-big">{t("createEvent")}</Link>
        </div>
      </main>
    </>
  );
}
