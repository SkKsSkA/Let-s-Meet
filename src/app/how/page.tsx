import { serverMessages } from "@/lib/i18n/server";
import Link from "next/link";
import { ScrollScene } from "@/components/ScrollScene";
import { SiteHeader } from "@/components/SiteHeader";

export function generateMetadata() {
  return { title: serverMessages()("howItWorks") };
}

/** «Как это работает»: три шага с анимацией при прокрутке (раньше были на главной). */
export default function HowPage() {
  const t = serverMessages();
  const STEPS = [
    { scene: "invite", title: t("describeEvent"), text: t("describeStep") },
    { scene: "share", title: t("shareLink"), text: t("shareStep") },
    { scene: "rsvp", title: t("trackReplies"), text: t("trackStep") },
  ] as const;
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-5 pb-16 pt-10 sm:px-8">
        <h1 className="h-display mb-8 text-[clamp(2.35rem,5.5vw,4.25rem)] leading-[1.05]">{t("threeSteps")}</h1>
        <div className="grid gap-6 sm:gap-10">
          {STEPS.map(({ scene, title, text }) => (
            <article key={scene} className="meet-scene" data-scene={scene}>
              <div className="meet-scene__copy">
                <h2 className="h-display text-[clamp(2rem,4.3vw,3.65rem)] leading-[1.06]">{title}</h2>
                <p className="mt-4 max-w-sm text-lg font-medium sm:text-xl">{text}</p>
              </div>
              <ScrollScene kind={scene} />
            </article>
          ))}
        </div>
        <div className="mt-12 flex flex-wrap items-center justify-between gap-6 rounded-[36px] border-2 border-ink bg-sun p-8 text-ink shadow-pop-lg sm:p-12">
          <div className="h-display basis-[320px] text-3xl leading-tight">{t("readyToMeet")}</div>
          <Link href="/new" className="btn-dark btn-big">{t("createEvent")}</Link>
        </div>
      </main>
    </>
  );
}
