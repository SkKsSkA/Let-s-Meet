"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { formatMoney } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";

/**
 * Интро-ролик перед сайтом: пять сцен «от идеи до праздника».
 * 1. Человек описывает встречу одной фразой.  2. ИИ собирает страницу.
 * 3. Ссылка улетает друзьям.  4. Гости отвечают и скидываются через Kaspi.
 * 5. Праздник — а организатор отдыхает.
 * Всё нарисовано CSS/SVG, без видеофайлов и библиотек. Показывается один раз,
 * потом — по кнопке «Смотреть интро». При «уменьшении движения» сам не запускается.
 */

const SCENES = [3600, 3800, 3400, 4200, 5200];
const STARTS = SCENES.map((_, i) => SCENES.slice(0, i).reduce((a, b) => a + b, 0));
const TOTAL = SCENES.reduce((a, b) => a + b, 0);
const STEP_KEYS: MessageKey[] = ["introStep1", "introStep2", "introStep3", "introStep4", "introStep5"];
const SEEN = "lm_intro_seen";
export const REPLAY_EVENT = "lm:intro";

// qazlingua-ignore: инициалы друзей на аватарках, не текст интерфейса
const LETTERS = "АДМЕТЖ";
const FRIENDS = (["bg-sun", "bg-mint", "bg-pink", "bg-sky", "bg-coral", "bg-violet"] as const).map((color, i) => ({
  letter: LETTERS[i],
  color,
  answer: i === 3 ? "maybe" : "yes",
}));

/** Детерминированный «случай», чтобы сервер и браузер рисовали одно и то же. */
const seeded = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const CONFETTI = Array.from({ length: 70 }, (_, i) => ({
  left: seeded(i, 1) * 100,
  delay: seeded(i, 2) * 2.6,
  dur: 2.4 + seeded(i, 3) * 2.2,
  color: ["#FFD43B", "#FF5A3C", "#B9A4FF", "#5EE6B8", "#FF9BD2", "#7CC8FF"][i % 6],
  rot: seeded(i, 4) * 360,
}));
const BALLOONS = Array.from({ length: 11 }, (_, i) => ({
  left: 4 + seeded(i, 5) * 92,
  delay: 0.3 + seeded(i, 6) * 2.4,
  dur: 4.5 + seeded(i, 7) * 2,
  color: ["#FFD43B", "#FF5A3C", "#B9A4FF", "#5EE6B8", "#FF9BD2", "#7CC8FF"][(i * 5) % 6],
  size: 46 + seeded(i, 8) * 30,
}));
const STARS = Array.from({ length: 46 }, (_, i) => ({ left: seeded(i, 9) * 100, top: seeded(i, 10) * 100, delay: seeded(i, 11) * 3, size: 2 + seeded(i, 12) * 3 }));
const BULBS = Array.from({ length: 18 }, (_, i) => i);

const FLIGHT = "M80 470 C 300 120, 560 620, 920 140";

const v = (vars: Record<string, string | number>) => vars as CSSProperties;

export function IntroFilm() {
  const { locale, t } = useLocale();
  const [open, setOpen] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [run, setRun] = useState(0);
  const start = useRef(0);
  const closeButton = useRef<HTMLButtonElement>(null);

  const play = useCallback(() => {
    setElapsed(0);
    setRun(r => r + 1);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    try { localStorage.setItem(SEEN, "1"); } catch { /* приватный режим */ }
  }, []);

  useEffect(() => {
    let seen = false;
    try { seen = localStorage.getItem(SEEN) === "1"; } catch { seen = false; }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!seen && !reduce) play();
    const replay = () => play();
    window.addEventListener(REPLAY_EVENT, replay);
    return () => window.removeEventListener(REPLAY_EVENT, replay);
  }, [play]);

  useEffect(() => {
    if (!open) return;
    start.current = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const value = now - start.current;
      setElapsed(Math.min(value, TOTAL));
      if (value < TOTAL) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    window.addEventListener("keydown", key);
    document.documentElement.style.overflow = "hidden";
    closeButton.current?.focus();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", key);
      document.documentElement.style.overflow = "";
    };
  }, [open, run, close]);

  if (!open) return null;

  const scene = Math.max(0, STARTS.findLastIndex(s => elapsed >= s));
  const local = elapsed - STARTS[scene];
  const prompt = t("promptExample");
  const typed = scene === 0 ? prompt.slice(0, Math.floor(Math.min(1, Math.max(0, (local - 500) / 2300)) * prompt.length)) : prompt;
  const s4 = scene === 3 ? Math.min(1, Math.max(0, (local - 300) / 3200)) : scene > 3 ? 1 : 0;
  const ease = 1 - (1 - s4) ** 3;
  const going = Math.round(ease * 12);
  const raised = Math.round((ease * 60000) / 500) * 500;
  const done = elapsed >= TOTAL - 1;
  const cls = (i: number) => `intro-scene intro-scene--${i + 1}${scene === i ? " is-active" : ""}${scene > i ? " is-past" : ""}`;

  return (
    <div className="intro" role="dialog" aria-modal="true" aria-label={t("introLabel")} key={run} data-scene={scene + 1}>
      <div className="intro__sky" aria-hidden="true">
        {STARS.map((s, i) => (
          <span key={i} className="intro__star" style={v({ left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size, animationDelay: `${s.delay}s` })} />
        ))}
        <div className="intro__glow intro__glow--a" />
        <div className="intro__glow intro__glow--b" />
      </div>

      <div className="intro__progress" aria-hidden="true">
        {SCENES.map((d, i) => (
          <span key={i} className="intro__bar">
            <span style={{ transform: `scaleX(${Math.min(1, Math.max(0, (elapsed - STARTS[i]) / d))})` }} />
          </span>
        ))}
      </div>
      <button ref={closeButton} type="button" className="intro__skip" onClick={close}>
        {done ? t("introToSite") : t("introSkip")}
      </button>

      <div className="intro__stage" aria-hidden="true">
        {/* ── 1–2. Телефон: фраза → ИИ собирает приглашение ── */}
        <div className={`intro-phone${scene <= 1 ? " is-on" : ""}${scene >= 2 ? " is-gone" : ""}`}>
          <div className="intro-phone__notch" />
          <div className={cls(0)}>
            <div className="intro-orb"><span /><span /><span /></div>
            <div className="intro-bubble">
              {typed}<i className="intro-caret" />
            </div>
            <div className="intro-send">
              <svg viewBox="0 0 24 24" width="22" height="22"><path d="M3 11.5 21 3l-6.5 18-3-7.5L3 11.5Z" fill="currentColor" /></svg>
            </div>
          </div>
          <div className={cls(1)}>
            <div className="intro-card">
              <div className="intro-card__head">
                <span className="intro-card__sparkle" />
                <strong>{t("sampleGreeting")}</strong>
              </div>
              <div className="intro-card__body">
                <p className="intro-chip intro-chip--1">
                  <svg viewBox="0 0 24 24" width="16" height="16"><rect x="3" y="5" width="18" height="16" rx="3" fill="none" stroke="currentColor" strokeWidth="2.4" /><path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" strokeWidth="2.4" /></svg>
                  {t("sampleDate")}
                </p>
                <p className="intro-chip intro-chip--2">
                  <svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 22s7-6.4 7-12a7 7 0 1 0-14 0c0 5.6 7 12 7 12Z" fill="none" stroke="currentColor" strokeWidth="2.4" /><circle cx="12" cy="10" r="2.6" fill="currentColor" /></svg>
                  {t("sampleLocation")}
                </p>
                <p className="intro-chip intro-chip--3">{t("dressCode")}: {t("bright")}</p>
                <ul className="intro-items">
                  {(["cake", "balloons", "drinks"] as const).map((k, i) => (
                    <li key={k} style={v({ "--i": i })}><span />{t(k)}</li>
                  ))}
                </ul>
                <div className="intro-publish">{t("done")}</div>
              </div>
            </div>
            {Array.from({ length: 9 }, (_, i) => <span key={i} className="intro-spark" style={v({ "--i": i })} />)}
          </div>
        </div>

        {/* ── 3. Ссылка летит друзьям (SVG монтируется только в своей сцене, чтобы анимация шла с начала) ── */}
        <div className={cls(2)}>
          {scene === 2 && (
            <svg className="intro-trail" viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid meet">
              <mask id="intro-trail-mask">
                <path className="intro-trail__reveal" d={FLIGHT} pathLength={1} />
              </mask>
              <path className="intro-trail__line" d={FLIGHT} mask="url(#intro-trail-mask)" />
              <g opacity="0">
                <path d="M-34 -16 38 0-34 16-22 0Z" fill="#FFE98A" stroke="#120B35" strokeWidth="4" strokeLinejoin="round" />
                <path d="M38 0-22 0-30 14Z" fill="#F2C94C" stroke="#120B35" strokeWidth="4" strokeLinejoin="round" />
                <animateMotion dur="1.9s" begin="0.3s" fill="freeze" rotate="auto" path={FLIGHT} calcMode="spline" keyTimes="0;1" keyPoints="0;1" keySplines="0.5 0 0.4 1" />
                <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.08;0.85;1" dur="1.9s" begin="0.3s" fill="freeze" />
              </g>
            </svg>
          )}
        </div>

        {/* ── 3–4. Друзья, ответы и сбор через Kaspi ── */}
        <div className={`intro-friends${scene === 2 || scene === 3 ? " is-on" : ""}${scene === 3 ? " is-answering" : ""}`}>
          {FRIENDS.map((f, i) => (
            <div key={i} className="intro-friend" style={v({ "--i": i, "--a": `${(i / FRIENDS.length) * 360 - 90}deg` })}>
              <div className={`intro-friend__face ${f.color}`}>{f.letter}</div>
              <span className="intro-friend__msg" />
              <span className={`intro-friend__badge intro-friend__badge--${f.answer}`}>
                {f.answer === "yes"
                  ? <svg viewBox="0 0 24 24" width="16" height="16"><path d="m5 12.5 4.5 4.5L19 7" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  : <svg viewBox="0 0 24 24" width="16" height="16"><circle cx="6" cy="12" r="2.2" fill="currentColor" /><circle cx="12" cy="12" r="2.2" fill="currentColor" /><circle cx="18" cy="12" r="2.2" fill="currentColor" /></svg>}
              </span>
            </div>
          ))}
          <div className="intro-hub">
            {scene === 3 ? <strong className="intro-hub__count">{going}</strong> : <svg viewBox="0 0 24 24" width="34" height="34"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>}
          </div>
          <span className={`intro-hub__label${scene === 3 ? " is-on" : ""}`}>{t("statusYes")}</span>
        </div>
        <div className={cls(3)}>
          <div className="intro-kaspi">
            <div className="intro-kaspi__head">Kaspi</div>
            <p className="intro-kaspi__label">{t("raised")}</p>
            <p className="intro-kaspi__sum">{formatMoney(raised, locale)}</p>
            <div className="intro-kaspi__bar"><span style={{ transform: `scaleX(${ease})` }} /></div>
            {Array.from({ length: 7 }, (_, i) => <span key={i} className="intro-coin" style={v({ "--i": i })}>₸</span>)}
          </div>
        </div>

        {/* ── 5. Праздник: все веселятся, организатор отдыхает ── */}
        <div className={cls(4)}>
          <div className="intro-lights">
            {BULBS.map(i => <span key={i} style={v({ "--i": i })} />)}
          </div>
          <div className="intro-beam intro-beam--l" />
          <div className="intro-beam intro-beam--r" />
          <div className="intro-disco"><span /></div>
          {BALLOONS.map((b, i) => (
            <span key={i} className="intro-balloon" style={v({ left: `${b.left}%`, width: b.size, height: b.size * 1.2, background: b.color, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s` })} />
          ))}
          {CONFETTI.map((c, i) => (
            <span key={i} className="intro-confetti" style={v({ left: `${c.left}%`, background: c.color, animationDelay: `${c.delay}s`, animationDuration: `${c.dur}s`, "--r": `${c.rot}deg` })} />
          ))}
          <div className="intro-crowd">
            {["#FF9BD2", "#7CC8FF", "#5EE6B8", "#FFD43B"].map((color, i) => (
              <div key={i} className="intro-dancer" style={v({ "--c": color, "--i": i })}>
                <span className="intro-dancer__head" />
                <span className="intro-dancer__body" />
                <span className="intro-dancer__arm intro-dancer__arm--l" />
                <span className="intro-dancer__arm intro-dancer__arm--r" />
              </div>
            ))}
          </div>
          <div className="intro-chill">
            <div className="intro-chill__chair" />
            <div className="intro-chill__person">
              <span className="intro-chill__head"><i /></span>
              <span className="intro-chill__body" />
              <span className="intro-chill__drink" />
            </div>
            {[0, 1, 2].map(i => (
              <svg key={i} className="intro-note" style={v({ "--i": i })} viewBox="0 0 24 24" width="26" height="26"><path d="M9 18V5l11-2v13" fill="none" stroke="#fff" strokeWidth="2.4" /><circle cx="6.5" cy="18" r="3" fill="#fff" /><circle cx="17.5" cy="16" r="3" fill="#fff" /></svg>
            ))}
          </div>
        </div>
      </div>

      <div className="intro__caption" key={scene}>
        <span className="intro__step">{String(scene + 1).padStart(2, "0")} / 05</span>
        <p className={scene === 4 ? "intro__finale" : undefined}>{t(STEP_KEYS[scene])}</p>
        {scene === 4 && (
          <div className="intro__end">
            <p>{t("introFinaleSub")}</p>
            <div className="intro__actions">
              <Link href="/new" className="btn-sun" onClick={close}>{t("createEvent")}</Link>
              <button type="button" className="btn-mint" onClick={close}>{t("introToSite")}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Кнопка повторного показа интро (на главной). */
export function IntroReplayButton({ className = "" }: { className?: string }) {
  const { t } = useLocale();
  return (
    <button type="button" className={`intro-replay ${className}`} onClick={() => window.dispatchEvent(new Event(REPLAY_EVENT))}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" /></svg>
      {t("introReplay")}
    </button>
  );
}
