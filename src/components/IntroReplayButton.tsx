"use client";

import { useLocale } from "./LocaleProvider";

export const REPLAY_EVENT = "lm:intro";

/** Кнопка повторного показа интро (на главной). Сам ролик грузится отдельно, см. IntroFilmLazy. */
export function IntroReplayButton({ className = "" }: { className?: string }) {
  const { t } = useLocale();
  return (
    <button type="button" className={`intro-replay ${className}`} onClick={() => window.dispatchEvent(new Event(REPLAY_EVENT))}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" /></svg>
      {t("introReplay")}
    </button>
  );
}
