import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { CATALOGS, LOCALES } from "@/lib/i18n";
import { getLocale, serverMessages } from "@/lib/i18n/server";
import { isAnalyticsOwner } from "@/lib/owner-analytics";
import baseline from "@/lib/qazlingua/baseline.json";
import { GLOSSARY, CATEGORY_TITLES, type TermCategory } from "@/lib/qazlingua/glossary";
import { RULES, type CatalogLocale, type Issue } from "@/lib/qazlingua/rules";
import { listReviews, localizationReport, pendingPatch } from "@/lib/qazlingua/server";
import { getServerSupabase } from "@/lib/supabase/server";
import { IssueFixer } from "./IssueFixer";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return { title: serverMessages()("qlTitle"), robots: { index: false, follow: false } };
}

const SEVERITY_BG = { error: "bg-coral", warning: "bg-sun", info: "bg-sky" } as const;

export default async function LocalizationPage({ searchParams }: { searchParams: { only?: string } }) {
  const db = getServerSupabase();
  const user = db ? (await db.auth.getUser()).data.user : null;
  if (!user) redirect("/login?next=/owner/localization");
  if (!isAnalyticsOwner(user)) notFound();

  const t = serverMessages();
  const locale = getLocale();
  const onlyErrors = searchParams.only === "errors";
  const report = localizationReport();
  const reviews = await listReviews(user);
  const patch = reviews ? pendingPatch(reviews) : [];
  const catalogs = CATALOGS as unknown as Record<CatalogLocale, Record<string, string>>;

  const visible = report.issues.filter(i => (onlyErrors ? i.severity === "error" : true));
  const groups = new Map<string, Issue[]>();
  for (const issue of visible) {
    const id = `${issue.locale}:${issue.key}`;
    groups.set(id, [...(groups.get(id) ?? []), issue]);
  }
  const source = report.source.filter(i => (onlyErrors ? i.severity === "error" : true));
  const before = Object.fromEntries(baseline.summary.map(s => [s.locale, s]));
  const snapshotDate = new Intl.DateTimeFormat(LOCALES[locale].intl, { dateStyle: "medium", timeStyle: "short" }).format(new Date(report.snapshotAt));
  const categories = [...new Set(GLOSSARY.map(term => term.category))] as TermCategory[];

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl space-y-6 px-5 pb-12 pt-4 sm:px-8">
        <p><Link href="/owner" className="font-bold underline">← {t("ownerAnalytics")}</Link></p>
        <h1 className="h-display text-3xl">{t("qlTitle")}</h1>
        <p className="max-w-3xl">{t("qlIntro")}</p>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {report.summary.map(s => (
            <section key={s.locale} className="card-pop bg-violet">
              <h2 className="text-lg font-bold">{LOCALES[s.locale].label}</h2>
              <p className="mt-2 text-3xl font-extrabold">{s.quality}%</p>
              <p className="text-sm">
                {t("qlQuality")}
                {before[s.locale] && before[s.locale].quality !== s.quality && ` (${before[s.locale].quality}% → ${s.quality}%)`}
              </p>
              <p className="mt-2 text-sm">{t("qlCoverage")}: {s.coverage}%</p>
              <p className="text-sm">{t("qlCounts", { errors: s.errors, warnings: s.warnings })}</p>
            </section>
          ))}
          <section className="card-pop bg-mint">
            <h2 className="text-lg font-bold">{t("qlCode")}</h2>
            <p className="mt-2 text-3xl font-extrabold">{report.code.hardcoded}</p>
            <p className="text-sm">
              {t("qlHardcoded", { count: report.code.hardcoded })}
              {baseline.code.hardcoded !== report.code.hardcoded && ` (${baseline.code.hardcoded} → ${report.code.hardcoded})`}
            </p>
            <p className="mt-2 text-sm">{t("qlSnapshot", { date: snapshotDate })}</p>
          </section>
        </div>

        <section className="card-pop space-y-4 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="h-display text-2xl">{t("qlIssues")}</h2>
            <nav className="flex flex-wrap gap-3" aria-label={t("qlFilter")}>
              <Link href="/owner/localization" aria-current={!onlyErrors ? "page" : undefined} className={!onlyErrors ? "btn-sun" : "btn-mint"}>{t("all")}</Link>
              <Link href="/owner/localization?only=errors" aria-current={onlyErrors ? "page" : undefined} className={onlyErrors ? "btn-sun" : "btn-mint"}>{t("qlOnlyErrors")}</Link>
            </nav>
          </div>
          {groups.size === 0 && source.length === 0 && <p>{t("qlNoIssues")}</p>}
          <ul className="space-y-4">
            {[...groups.values()].map(list => {
              const { locale: lang, key } = list[0];
              const current = catalogs[lang][key as string] ?? "";
              return (
                <li key={`${lang}:${key}`} className="rounded-2xl border-2 border-ink p-4">
                  <p className="font-mono text-sm">{lang}.{key}</p>
                  <p lang={lang} className="mt-1 text-lg">{current || "—"}</p>
                  <p lang="ru" className="mt-1 text-sm opacity-80">RU: {catalogs.ru[key as string]}</p>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {list.map((issue, i) => (
                      <li key={i} className={`rounded-full border-2 border-ink px-3 py-1 text-sm font-semibold ${SEVERITY_BG[issue.severity]}`}>
                        {issue.rule} · {RULES[issue.rule].title[locale]}{issue.detail ? ` — ${issue.detail}` : ""}
                      </li>
                    ))}
                  </ul>
                  {list.some(i => i.severity !== "info") && (
                    <IssueFixer locale={lang} msgKey={key as string} current={current} autoFix={list.find(i => i.fix && i.rule !== "QL008")?.fix} />
                  )}
                </li>
              );
            })}
            {source.map((issue, i) => (
              <li key={`src-${i}`} className="rounded-2xl border-2 border-ink p-4">
                <p className="font-mono text-sm">{t("qlWhere")}: {issue.file}:{issue.line}</p>
                <p className="mt-1 text-lg">{issue.text}</p>
                <p className={`mt-2 inline-block rounded-full border-2 border-ink px-3 py-1 text-sm font-semibold ${SEVERITY_BG[issue.severity]}`}>
                  {issue.rule} · {RULES[issue.rule].title[locale]}{issue.detail ? ` — ${issue.detail}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section className="card-pop space-y-3 bg-sky">
          <h2 className="h-display text-2xl">{t("qlReviews")}</h2>
          {!reviews ? <p role="status">{t("qlReviewsUnavailable")}</p> : reviews.length === 0 ? <p>{t("qlReviewsEmpty")}</p> : (
            <ul className="space-y-2">
              {reviews.filter(r => r.status === "approved").slice(0, 20).map(r => (
                <li key={r.id} className="rounded-2xl border-2 border-ink bg-white p-3">
                  <p className="font-mono text-sm">{r.locale}.{r.message_key} · {r.source}</p>
                  <p lang={r.locale}><s>{r.before_text}</s></p>
                  <p lang={r.locale} className="font-semibold">{r.after_text}</p>
                </li>
              ))}
            </ul>
          )}
          {patch.length > 0 && (
            <>
              <a href="/api/owner/localization" className="btn-dark inline-block">{t("qlExport")} ({patch.length})</a>
              <p className="text-sm">{t("qlExportHint")}</p>
            </>
          )}
        </section>

        <section className="card-pop space-y-3 bg-mint">
          <h2 className="h-display text-2xl">{t("qlGlossary")}</h2>
          <p>{t("qlGlossaryCount", {
            count: GLOSSARY.length,
            enforced: GLOSSARY.filter(term => term.enforce).length,
            review: GLOSSARY.filter(term => term.status === "review").length,
          })}</p>
          {categories.map(category => (
            <details key={category} className="rounded-2xl border-2 border-ink bg-white p-3">
              <summary className="cursor-pointer font-bold">{CATEGORY_TITLES[category][locale]} · {GLOSSARY.filter(term => term.category === category).length}</summary>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead>
                    <tr><th className="p-1">RU</th><th className="p-1">KK</th><th className="p-1">EN</th><th className="p-1">{t("qlNote")}</th></tr>
                  </thead>
                  <tbody>
                    {GLOSSARY.filter(term => term.category === category).map(term => (
                      <tr key={term.id} className="border-t border-ink/20 align-top">
                        <td lang="ru" className="p-1">{term.ru}</td>
                        <td lang="kk" className="p-1 font-semibold">
                          {term.kk}
                          {term.status === "review" && <span className="ml-2 rounded-full bg-sun px-2 text-xs">{t("qlNeedsReview")}</span>}
                        </td>
                        <td lang="en" className="p-1">{term.en}</td>
                        <td className="p-1">
                          {term.forbidden?.length ? <span lang="kk">✗ {term.forbidden.join(", ")}. </span> : null}
                          {term.note}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          ))}
        </section>
      </main>
    </>
  );
}
