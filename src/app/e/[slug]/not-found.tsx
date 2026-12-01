import { serverMessages } from "@/lib/i18n/server";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";

export default function NotFound() {
  const t = serverMessages();
  return (
    <>
    <SiteHeader />
    <main className="mx-auto max-w-xl px-5 py-8">
      <div className="card-pop mt-10">
        <h1 className="h-display text-2xl">{t("notFound")}</h1>
        <p className="mt-3">{t("notFoundHint")}</p>
        <Link href="/" className="btn-sun mt-5">
          {t("home")}
        </Link>
      </div>
    </main>
    </>
  );
}
