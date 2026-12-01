"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "./LocaleProvider";

/** Разделы сайта. Активный пункт подсвечивается, на телефоне эти же ссылки в меню «☰». */
export function useSections() {
  const { t } = useLocale();
  return [
    { href: "/how", label: t("howItWorks") },
    { href: "/formats", label: t("navFormats") },
    { href: "/e/demo", label: t("navExample") },
  ];
}

export function HeaderNav() {
  const pathname = usePathname();
  const sections = useSections();
  return (
    <ul className="site-nav">
      {sections.map((s) => (
        <li key={s.href}>
          <Link href={s.href} className="site-nav__link" aria-current={pathname === s.href ? "page" : undefined}>
            {s.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Меню для телефона: разделы, аккаунт и создание встречи. Закрывается при переходе. */
export function MobileMenu({ signedIn }: { signedIn: boolean }) {
  const { t } = useLocale();
  const pathname = usePathname();
  const sections = useSections();
  return (
    <details className="mobile-menu" key={pathname}>
      <summary className="mobile-menu__button" aria-label={t("menu")}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
      </summary>
      <div className="mobile-menu__panel">
        {sections.map((s) => (
          <Link key={s.href} href={s.href} className="mobile-menu__link" aria-current={pathname === s.href ? "page" : undefined}>
            {s.label}
          </Link>
        ))}
        <hr className="mobile-menu__rule" />
        {signedIn ? (
          <>
            <Link href="/dashboard" className="mobile-menu__link">{t("myEvents")}</Link>
            <form action="/auth/signout" method="post">
              <button className="mobile-menu__link w-full text-left">{t("signOut")}</button>
            </form>
          </>
        ) : (
          <Link href="/login" className="mobile-menu__link">{t("signIn")}</Link>
        )}
        <Link href="/new" className="btn-sun mt-2 w-full">{t("createEvent")}</Link>
      </div>
    </details>
  );
}
