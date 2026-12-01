import { serverMessages } from "@/lib/i18n/server";
import Link from "next/link";
import { IntroFilmLazy } from "@/components/IntroFilmLazy";
import { IntroReplayButton } from "@/components/IntroReplayButton";
import { SiteHeader } from "@/components/SiteHeader";

/**
 * Главная — коротко: первый экран, три шага одной строкой и два действия.
 * Подробные анимированные шаги живут на /how, все форматы встреч — на /formats.
 */
export default function Home() {
  const t = serverMessages();
  const STEPS = [
    { title: t("describeEvent"), text: t("describeStep"), color: "bg-sun" },
    { title: t("shareLink"), text: t("shareStep"), color: "bg-violet" },
    { title: t("trackReplies"), text: t("trackStep"), color: "bg-pink" },
  ];
  return (
    <div className="relative overflow-clip">
      <IntroFilmLazy />
      {/* Декоративные цветные формы по краям, за контентом */}
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 top-40 hidden sm:block h-56 w-56 rounded-full bg-coral" />
      <div aria-hidden="true" className="pointer-events-none absolute -left-24 top-[470px] hidden sm:block h-36 w-36 rounded-full bg-sun" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-10 top-[1020px] hidden sm:block h-28 w-28 rounded-full bg-sky" />

      <SiteHeader />
      <div className="relative z-10">
        <main>
          <section className="mx-auto flex max-w-6xl flex-wrap items-center gap-12 px-5 pb-14 pt-10 sm:px-8">
            <div className="min-w-0 flex-1 basis-[420px]">
              <p className="inline-block rounded-full border-2 border-ink bg-mint px-4 py-2 text-sm font-bold text-ink">
                {t("heroBadge")}
              </p>
              <h1 className="h-display mt-6 text-[clamp(2.7rem,7vw,5rem)] leading-[1.04]">
                {t("heroTitle")} <span className="text-sun">{t("heroAccent")}</span>
              </h1>
              <p className="mt-6 max-w-xl text-xl text-white/90 sm:text-2xl">
                {t("heroDescription")}
              </p>
              <div className="mt-9 flex flex-wrap gap-4">
                <Link href="/new" className="btn-sun btn-big">
                  {t("agentCTA")}
                </Link>
                <Link href="/e/demo" className="btn-mint btn-big">
                  {t("viewExample")}
                </Link>
                <IntroReplayButton />
              </div>
            </div>

            <div className="relative flex min-h-[460px] flex-1 basis-[340px] items-center justify-center">
              <div
                aria-hidden="true"
                className="invite-sticker absolute right-[6%] top-2 z-10 flex h-28 w-28 rotate-[10deg] items-center justify-center rounded-full px-3 border-2 border-ink bg-sun text-center text-sm font-extrabold leading-tight text-ink"
              >
                RSVP
                <br />{t("oneClick")}
              </div>
              <div className="invite-preview w-[320px] -rotate-3 overflow-hidden rounded-[28px] border-2 border-ink bg-violet text-ink shadow-pop-lg">
                <div className="flex h-36 flex-col justify-end border-b-2 border-ink bg-coral p-5">
                  <div className="h-display text-2xl leading-tight">{t("sampleGreeting")}</div>
                </div>
                <div className="flex flex-col gap-3 p-5 font-semibold">
                  <span>{t("sampleDate")}</span>
                  <span>{t("sampleLocation")}</span>
                  <span>{t("sampleDress")}</span>
                  <div className="mt-1 flex gap-2.5">
                    <span className="flex-1 rounded-full border-2 border-ink bg-sun py-3 text-center font-bold">{t("rsvpYes")}</span>
                    <span className="flex-1 rounded-full border-2 border-ink bg-pink py-3 text-center font-bold">{t("rsvpNo")}</span>
                  </div>
                  <span className="text-sm font-medium">{t("sampleReplies")}</span>
                </div>
              </div>
            </div>
          </section>

          <section className="mx-auto max-w-6xl px-5 pb-14 sm:px-8" aria-labelledby="steps-title">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <h2 id="steps-title" className="h-display text-[clamp(2rem,4.5vw,3.25rem)] leading-[1.05]">{t("threeSteps")}</h2>
              <Link href="/how" className="site-nav__link border border-white/30">{t("learnMore")} →</Link>
            </div>
            <ol className="grid gap-5 md:grid-cols-3">
              {STEPS.map(({ title, text, color }, i) => (
                <li key={title} className={`card-pop ${color} flex flex-col gap-3 p-6`}>
                  <span className="grid h-11 w-11 place-items-center rounded-full border-2 border-ink bg-white text-lg font-extrabold">{i + 1}</span>
                  <h3 className="h-display text-2xl leading-tight">{title}</h3>
                  <p className="font-medium">{text}</p>
                </li>
              ))}
            </ol>
          </section>

          <section className="mx-auto grid max-w-6xl gap-5 px-5 pb-12 sm:px-8 md:grid-cols-2">
            <div className="flex flex-col items-start gap-4 rounded-[32px] border-2 border-ink bg-violet p-8 text-ink shadow-pop-lg">
              <h2 className="h-display text-3xl leading-tight">{t("anyEvent")}</h2>
              <p className="font-medium">{t("occasionsDescription")}</p>
              <Link href="/formats" className="btn-dark mt-auto">{t("allFormats")} →</Link>
            </div>
            <div className="flex flex-col items-start gap-4 rounded-[32px] border-2 border-ink bg-sun p-8 text-ink shadow-pop-lg">
              <h2 className="h-display text-3xl leading-tight">{t("readyToMeet")}</h2>
              <Link href="/new" className="btn-dark btn-big mt-auto">{t("createEvent")}</Link>
            </div>
          </section>
        </main>
        <footer className="mx-auto flex max-w-6xl flex-wrap justify-between gap-3 px-5 pb-10 text-sm font-medium text-white/80 sm:px-8">
          <span>© 2026 Let&apos;s meet!</span>
        </footer>
      </div>
    </div>
  );
}
