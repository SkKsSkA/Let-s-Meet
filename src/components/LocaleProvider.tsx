"use client";

import { createContext, useContext, useEffect, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LOCALES, LOCALE_COOKIE, resolveLocale, translate, type Locale } from "@/lib/i18n";

const LocaleContext = createContext<Locale>("ru");

export function useLocale() {
  const locale = useContext(LocaleContext);
  return { locale, t: translate(locale) };
}

/** Переключатель языка в шапке: «Ру / Қаз / Eng». Нативный select — работает с клавиатуры и на телефоне. */
export function LanguagePicker() {
  const router = useRouter();
  const { locale, t } = useLocale();
  const [ready, setReady] = useState(false);
  const [pending, startTransition] = useTransition();
  useEffect(() => setReady(true), []);

  return (
    <label className="lang-picker">
      <span className="sr-only">{t("language")}</span>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="lang-picker__globe">
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" />
      </svg>
      <select
        className="lang-picker__select"
        value={locale}
        disabled={!ready || pending}
        onChange={(event) => {
          const language = resolveLocale(event.target.value);
          document.cookie = `${LOCALE_COOKIE}=${language}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
          startTransition(() => router.refresh());
        }}
      >
        {(Object.keys(LOCALES) as Locale[]).map((language) => (
          <option key={language} value={language} lang={language} title={LOCALES[language].label}>
            {LOCALES[language].short}
          </option>
        ))}
      </select>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="lang-picker__chevron">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </label>
  );
}

export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}
