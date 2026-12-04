import { serverMessages } from "@/lib/i18n/server";
import Link from "next/link";
import { Logo } from "./Logo";
import { HeaderNav, MobileMenu } from "./HeaderNav";
import { LanguagePicker } from "./LocaleProvider";
import { cookies } from "next/headers";
import { readSessionClaims, sessionFresh } from "@/lib/supabase/session";

/**
 * Шапка в одну строку на всю ширину: логотип в левом углу, разделы рядом с ним,
 * справа язык, аккаунт и «Создать встречу». Прилипает к верху при прокрутке.
 * Живёт в общем layout: при переходах по сайту не перерисовывается и в сеть не ходит.
 * «Вошёл ли» читается из cookie сессии — только для вида кнопок, данные это не открывает.
 */
export async function SiteHeader() {
  const t = serverMessages();
  const user = sessionFresh(readSessionClaims(cookies().getAll()));

  return (
    <header className="site-header">
      <div className="site-header__inner">
        <Logo />
        <nav className="hidden xl:block" aria-label={t("mainNav")}>
          <HeaderNav />
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <LanguagePicker />
          <div className="hidden items-center gap-1 xl:flex">
            {user ? (
              <>
                <Link href="/dashboard" className="site-nav__link">{t("myEvents")}</Link>
                <form action="/auth/signout" method="post">
                  <button className="site-nav__link">{t("signOut")}</button>
                </form>
              </>
            ) : (
              <Link href="/login" className="site-nav__link">{t("signIn")}</Link>
            )}
          </div>
          <Link href="/new" className="btn-sun btn-compact hidden sm:inline-flex">
            {t("createEvent")}
          </Link>
          <div className="xl:hidden">
            <MobileMenu signedIn={Boolean(user)} />
          </div>
        </div>
      </div>
    </header>
  );
}
