"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { formatMoney } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import { introSpans, type IntroSlot } from "@/lib/ml/intro-spans";
import { REPLAY_EVENT } from "./IntroReplayButton";
import "@/app/intro.css";

/**
 * Интро-ролик: шесть сцен, снятых «камерой».
 * 1. Ночной Алматы, камера наезжает, из темноты поднимается телефон, человек печатает фразу.
 * 2. ML-модель размечает фразу, по нейросети бегут сигналы, считается прогноз явки, собирается приглашение.
 * 3. Карта OpenStreetMap наклоняется, камера летит к месту, падает метка.
 * 4. Ссылка разлетается по телефонам друзей, приходят уведомления и ответы.
 * 5. Монеты падают в сбор Kaspi, сумма растёт.
 * 6. Праздник: гирлянды, боке, конфетти, а организатор отдыхает.
 * Всё нарисовано CSS/SVG без видеофайлов и библиотек. Камера (наезды, наклоны, лёгкая «ручная» тряска)
 * считается в JS по времени; тяжёлые статичные слои мемоизированы, поэтому кадр перерисовывается быстро.
 * Показывается один раз, потом — по кнопке «Смотреть интро». При «уменьшении движения» сам не запускается.
 */

const SCENES = [5200, 5000, 4600, 4400, 4200, 6400];
const STARTS = SCENES.map((_, i) => SCENES.slice(0, i).reduce((a, b) => a + b, 0));
const TOTAL = SCENES.reduce((a, b) => a + b, 0);
const STEP_KEYS: MessageKey[] = ["introStep1", "introStep2", "introStepMap", "introStep3", "introStep4", "introStep5"];
const SEEN = "lm_intro_seen";
// qazlingua-ignore: название бренда
const BRAND = "Let's meet!";

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const prog = (t: number, from: number, dur: number) => clamp((t - from) / dur);
const easeOut = (x: number) => 1 - (1 - x) ** 3;
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const v = (vars: Record<string, string | number>) => vars as CSSProperties;

/** Детерминированный «случай», чтобы сервер и браузер рисовали одно и то же. */
const seeded = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const PALETTE = ["#C8F542", "#FF6A3D", "#9F94FF", "#E6FBA4", "#FFB49B", "#C9C0FF"];
const SLOT_COLOR: Record<IntroSlot, string> = { TITLE: "#FF6A3D", DATE: "#9F94FF", TIME: "#2FB7A8", GUESTS: "#C8F542", DRESS: "#FFB49B" };
const SLOT_LABEL: Record<IntroSlot, MessageKey> = { TITLE: "mlFieldTitle", DATE: "mlFieldDate", TIME: "mlFieldTime", GUESTS: "mlFieldGuests", DRESS: "mlFieldDress" };
const SLOT_CONF: Record<IntroSlot, number> = { TITLE: 99, DATE: 98, TIME: 99, GUESTS: 100, DRESS: 97 };

// qazlingua-ignore: инициалы друзей на аватарках, не текст интерфейса
const LETTERS = "АДМЕТЖ";
const FRIENDS = LETTERS.split("").map((letter, i) => ({ letter, color: PALETTE[i], answer: i === 3 ? "maybe" : "yes" }));

const KEY_ROWS = [10, 9, 7];
const KEY_COUNT = KEY_ROWS.reduce((a, b) => a + b, 0);

/* ───────────── Статичные слои (рисуются один раз) ───────────── */

/** Зубчатый хребет: опорные вершины + мелкий детерминированный шум, как у настоящих гор. */
function ridge(peaks: [number, number][], salt: number, rough: number) {
  const pts: string[] = [];
  for (let k = 0; k < peaks.length - 1; k++) {
    const [x0, y0] = peaks[k];
    const [x1, y1] = peaks[k + 1];
    for (let j = 0; j < 8; j++) {
      const f = j / 8;
      const jitter = j === 0 ? 0 : (seeded(k * 8 + j, salt) - 0.5) * rough;
      pts.push(`${(x0 + (x1 - x0) * f).toFixed(1)} ${(y0 + (y1 - y0) * f + jitter).toFixed(1)}`);
    }
  }
  const [xl, yl] = peaks[peaks.length - 1];
  return `M${pts.join(" L")} L${xl} ${yl} L1600 900 L0 900Z`;
}
const RIDGE_FAR = ridge([[0, 560], [150, 400], [260, 460], [420, 250], [560, 410], [700, 300], [860, 460], [1010, 255], [1160, 410], [1300, 315], [1460, 430], [1600, 360]], 13, 26);
const RIDGE_MID = ridge([[0, 650], [180, 510], [330, 585], [520, 445], [690, 565], [880, 480], [1060, 595], [1250, 485], [1420, 575], [1600, 505]], 17, 18);

function City() {
  const buildings: { x: number; w: number; h: number }[] = [];
  for (let x = -20, i = 0; x < 1640; i++) {
    const w = 46 + seeded(i, 1) * 74;
    const centre = 1 - Math.abs(x - 800) / 900;
    buildings.push({ x, w, h: 90 + seeded(i, 2) * 170 + centre * 190 });
    x += w + 4 + seeded(i, 3) * 8;
  }
  const windows: { x: number; y: number; d: number; flick: boolean }[] = [];
  buildings.forEach((b, bi) => {
    const cols = Math.floor((b.w - 12) / 13);
    const rows = Math.floor((b.h - 24) / 17);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const s = seeded(bi * 97 + r * 13 + c, 4);
        if (s > 0.62) windows.push({ x: b.x + 8 + c * 13, y: 900 - b.h + 14 + r * 17, d: seeded(bi + r + c, 5) * 6, flick: s > 0.97 });
      }
  });
  return (
    <svg className="intro-city" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
      <defs>
        <linearGradient id="ic-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0B0626" />
          <stop offset="0.55" stopColor="#2A1A78" />
          <stop offset="1" stopColor="#6B3FA8" />
        </linearGradient>
        <linearGradient id="ic-fog" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FF6A3D" stopOpacity="0" />
          <stop offset="1" stopColor="#FF8A5C" stopOpacity="0.55" />
        </linearGradient>
        <linearGradient id="ic-far" gradientUnits="userSpaceOnUse" x1="0" y1="240" x2="0" y2="700">
          <stop offset="0" stopColor="#F4F1FF" />
          <stop offset="0.16" stopColor="#D9D3FF" />
          <stop offset="0.2" stopColor="#5A48B4" />
          <stop offset="1" stopColor="#2E1F86" />
        </linearGradient>
        <linearGradient id="ic-mid" gradientUnits="userSpaceOnUse" x1="0" y1="420" x2="0" y2="760">
          <stop offset="0" stopColor="#CFC8F5" />
          <stop offset="0.1" stopColor="#A99FE0" />
          <stop offset="0.14" stopColor="#3A2A90" />
          <stop offset="1" stopColor="#1E1266" />
        </linearGradient>
        <linearGradient id="ic-haze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6B3FA8" stopOpacity="0" />
          <stop offset="1" stopColor="#8A5CC0" stopOpacity="0.45" />
        </linearGradient>
        <linearGradient id="ic-bld" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#1E1456" /><stop offset="0.5" stopColor="#140B3D" /><stop offset="1" stopColor="#0D0630" /></linearGradient>
        <linearGradient id="ic-bld2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#261A66" /><stop offset="0.5" stopColor="#1A1050" /><stop offset="1" stopColor="#110838" /></linearGradient>
        <radialGradient id="ic-moon"><stop offset="0.55" stopColor="#FFF8E7" /><stop offset="1" stopColor="#FFF8E7" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#ic-sky)" />
      <circle cx="1240" cy="170" r="90" fill="url(#ic-moon)" opacity="0.9" />
      {Array.from({ length: 70 }, (_, i) => (
        <circle key={i} className="intro-twinkle" cx={seeded(i, 6) * 1600} cy={seeded(i, 7) * 420} r={0.6 + seeded(i, 8) * 1.6} fill="#fff" style={{ animationDelay: `${seeded(i, 9) * 4}s` }} />
      ))}
      {/* Заилийский Алатау: три плана гор; снег — это градиент с резкой границей, поэтому шапки точно повторяют хребет */}
      <path d={RIDGE_FAR} fill="url(#ic-far)" />
      <rect y="380" width="1600" height="260" fill="url(#ic-haze)" />
      <path d={RIDGE_MID} fill="url(#ic-mid)" />
      <rect y="520" width="1600" height="200" fill="url(#ic-haze)" />
      {/* Телебашня на холме */}
      <path d="M1360 640 Q1420 600 1500 640 L1500 900 L1360 900Z" fill="#1C1060" />
      <path d="M1428 612 L1424 470 L1432 470 Z" fill="#170E42" stroke="#3B2A8E" strokeWidth="2" />
      <rect x="1418" y="520" width="20" height="10" rx="3" fill="#2A1A78" />
      <circle className="intro-beacon" cx="1428" cy="466" r="5" fill="#FF3B30" />
      {buildings.map((b, i) => (
        <rect key={i} x={b.x} y={900 - b.h} width={b.w} height={b.h} fill={i % 3 ? "url(#ic-bld)" : "url(#ic-bld2)"} />
      ))}
      {windows.map((w, i) => (
        <rect key={i} className={w.flick ? "intro-win intro-win--flick" : "intro-win"} x={w.x} y={w.y} width="7" height="9" rx="1" style={{ animationDelay: `${w.d}s` }} />
      ))}
      <rect y="640" width="1600" height="260" fill="url(#ic-fog)" />
    </svg>
  );
}

const MAP_STREETS = (() => {
  const lines: { d: string; main: boolean; i: number }[] = [];
  for (let k = 0; k < 13; k++) {
    const y = 20 + k * 58 + seeded(k, 20) * 12;
    lines.push({ d: `M-40 ${y} L1040 ${y + 30 - seeded(k, 21) * 60}`, main: k % 4 === 2, i: k });
  }
  for (let k = 0; k < 16; k++) {
    const x = 10 + k * 66 + seeded(k, 22) * 14;
    lines.push({ d: `M${x} -40 L${x - 50 + seeded(k, 23) * 30} 740`, main: k % 5 === 3, i: k + 13 });
  }
  return lines;
})();

function OsmMap() {
  return (
    <svg className="intro-osm" viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid slice">
      <rect width="1000" height="700" fill="#F2EFE9" />
      {Array.from({ length: 150 }, (_, i) => (
        <rect key={i} x={(i % 15) * 66 + 18 + seeded(i, 30) * 10} y={Math.floor(i / 15) * 70 + 28 + seeded(i, 31) * 8} width={22 + seeded(i, 32) * 18} height={16 + seeded(i, 33) * 16} rx="2" fill="#D9D0C9" />
      ))}
      <path d="M90 120 h160 v110 h-160z M700 470 h190 v150 h-190z M430 40 h120 v70 h-120z" fill="#C8E6A8" />
      <circle cx="160" cy="175" r="22" fill="#ADD19E" />
      <path className="intro-osm__river" d="M-20 620 C 180 560, 260 640, 420 580 S 700 520, 820 560 S 980 520, 1040 500" />
      {MAP_STREETS.map(s => (
        <g key={s.i}>
          <path className="intro-osm__casing" d={s.d} strokeWidth={s.main ? 17 : 11} pathLength={1} style={v({ "--i": s.i })} />
          <path className={s.main ? "intro-osm__road intro-osm__road--main" : "intro-osm__road"} d={s.d} strokeWidth={s.main ? 12 : 7} pathLength={1} style={v({ "--i": s.i })} />
        </g>
      ))}
    </svg>
  );
}

const NN_LAYERS = [5, 7, 7, 4];
const NN = (() => {
  const nodes = NN_LAYERS.map((n, l) => Array.from({ length: n }, (_, k) => ({ x: 30 + l * 110, y: 150 + (k - (n - 1) / 2) * 38 })));
  const edges: string[] = [];
  for (let l = 0; l < nodes.length - 1; l++) for (const a of nodes[l]) for (const b of nodes[l + 1]) edges.push(`M${a.x} ${a.y} L${b.x} ${b.y}`);
  return { nodes, edges };
})();

function NeuralNet() {
  return (
    <svg className="intro-nn" viewBox="0 0 390 300">
      {NN.edges.map((d, i) => <path key={i} d={d} className="intro-nn__edge" />)}
      {Array.from({ length: 22 }, (_, i) => {
        const d = NN.edges[Math.floor(seeded(i, 40) * NN.edges.length)];
        return (
          <circle key={i} r="3.2" className="intro-nn__pulse">
            <animateMotion dur={`${0.7 + seeded(i, 41) * 0.6}s`} begin={`${seeded(i, 42) * 1.6}s`} repeatCount="indefinite" path={d} />
          </circle>
        );
      })}
      {NN.nodes.flat().map((n, i) => <circle key={i} cx={n.x} cy={n.y} r="8" className="intro-nn__node" style={{ animationDelay: `${(i % 7) * 0.18}s` }} />)}
    </svg>
  );
}

function Party() {
  const bokeh = Array.from({ length: 26 }, (_, i) => ({ l: seeded(i, 50) * 100, t: seeded(i, 51) * 70, s: 30 + seeded(i, 52) * 110, c: PALETTE[i % 6], d: seeded(i, 53) * 6 }));
  const confetti = Array.from({ length: 90 }, (_, i) => ({ l: seeded(i, 54) * 100, d: seeded(i, 55) * 3.4, dur: 3 + seeded(i, 56) * 2.6, c: PALETTE[i % 6], w: 7 + seeded(i, 57) * 7, sway: (seeded(i, 58) - 0.5) * 120 }));
  const balloons = Array.from({ length: 12 }, (_, i) => ({ l: 3 + seeded(i, 60) * 94, d: 0.2 + seeded(i, 61) * 2.6, dur: 5.5 + seeded(i, 62) * 2.5, c: PALETTE[(i * 5) % 6], s: 50 + seeded(i, 63) * 34 }));
  const strings = [
    { d: "M-20 60 Q 400 230 820 70", n: 12 },
    { d: "M780 50 Q 1200 220 1620 80", n: 12 },
    { d: "M-20 150 Q 800 360 1620 160", n: 20 },
  ];
  return (
    <>
      <div className="intro-bokeh">
        {bokeh.map((b, i) => <span key={i} style={v({ left: `${b.l}%`, top: `${b.t}%`, width: b.s, height: b.s, background: b.c, animationDelay: `${b.d}s` })} />)}
      </div>
      <div className="intro-beam intro-beam--l" />
      <div className="intro-beam intro-beam--r" />
      <svg className="intro-garland" viewBox="0 0 1600 400" preserveAspectRatio="xMidYMin slice">
        {strings.map((s, si) => (
          <g key={si} className="intro-garland__line" style={v({ "--i": si })}>
            <path d={s.d} fill="none" stroke="#0E0830" strokeWidth="2.5" />
            {Array.from({ length: s.n }, (_, k) => {
              const p = (k + 0.5) / s.n;
              const [x0, y0, cx, cy, x1, y1] = s.d.match(/-?\d+/g)!.map(Number);
              const x = (1 - p) ** 2 * x0 + 2 * (1 - p) * p * cx + p * p * x1;
              const y = (1 - p) ** 2 * y0 + 2 * (1 - p) * p * cy + p * p * y1;
              return <circle key={k} cx={x} cy={y + 9} r="7" className="intro-bulb" fill={PALETTE[(k + si) % 6]} style={{ animationDelay: `${(k % 4) * 0.35}s` }} />;
            })}
          </g>
        ))}
      </svg>
      <div className="intro-disco"><span /></div>
      {balloons.map((b, i) => (
        <span key={i} className="intro-balloon" style={v({ left: `${b.l}%`, width: b.s, height: b.s * 1.22, "--c": b.c, animationDelay: `${b.d}s`, animationDuration: `${b.dur}s` })}><i /></span>
      ))}
      {confetti.map((c, i) => (
        <span key={i} className="intro-confetti" style={v({ left: `${c.l}%`, width: c.w, height: c.w * 1.6, background: c.c, animationDelay: `${c.d}s`, animationDuration: `${c.dur}s`, "--sway": `${c.sway}px` })}><i style={{ background: c.c, animationDelay: `${c.d}s` }} /></span>
      ))}
    </>
  );
}

/* ───────────── Ролик ───────────── */

export function IntroFilm() {
  const { locale, t } = useLocale();
  const [open, setOpen] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [run, setRun] = useState(0);
  const [nav, setNav] = useState(0);
  const [paused, setPaused] = useState(false);
  const start = useRef(0);
  const now = useRef(0);
  const pausedAt = useRef<number | null>(null);
  const touch = useRef<{ x: number; y: number; at: number; held: boolean; timer: number } | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  const play = useCallback(() => {
    setElapsed(0);
    now.current = 0;
    pausedAt.current = null;
    setPaused(false);
    setRun(r => r + 1);
    setOpen(true);
  }, []);

  /** Перемотка как в сторис: на любую точку ролика, с паузой или без. */
  const seek = useCallback((target: number) => {
    const at = clamp(target, 0, TOTAL);
    const t0 = performance.now();
    start.current = t0 - at;
    if (pausedAt.current !== null) pausedAt.current = t0;
    now.current = at;
    setElapsed(at);
    setNav(n => n + 1);
  }, []);

  const pause = useCallback((on: boolean) => {
    const t0 = performance.now();
    if (on && pausedAt.current === null) pausedAt.current = t0;
    if (!on && pausedAt.current !== null) {
      start.current += t0 - pausedAt.current;
      pausedAt.current = null;
    }
    setPaused(on);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    try { localStorage.setItem(SEEN, "1"); } catch { /* приватный режим */ }
  }, []);

  /** Вперёд — следующая сцена (в конце закрывает ролик). Назад — начало сцены или предыдущая, как в сторис. */
  const step = useCallback((dir: 1 | -1) => {
    const current = Math.max(0, STARTS.findLastIndex(s => now.current >= s));
    if (dir > 0) {
      if (now.current >= TOTAL - 1) close();
      else seek(current === SCENES.length - 1 ? TOTAL : STARTS[current + 1]);
    } else {
      seek(now.current - STARTS[current] > 1200 || current === 0 ? STARTS[current] : STARTS[current - 1]);
    }
  }, [close, seek]);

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
    const tick = (t: number) => {
      if (pausedAt.current === null) {
        const value = Math.min(t - start.current, TOTAL);
        now.current = value;
        setElapsed(value);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      else if (event.key === "ArrowRight") step(1);
      else if (event.key === "ArrowLeft") step(-1);
      else if (event.key === " " && !(event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement)) {
        event.preventDefault();
        pause(pausedAt.current === null);
      }
    };
    window.addEventListener("keydown", key);
    document.documentElement.style.overflow = "hidden";
    closeButton.current?.focus();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", key);
      document.documentElement.style.overflow = "";
    };
  }, [open, run, close, step, pause]);

  const prompt = t("promptExample");
  const spans = useMemo(() => introSpans(prompt), [prompt]);
  const city = useMemo(() => <City />, []);
  const map = useMemo(() => <OsmMap />, []);
  const net = useMemo(() => <NeuralNet />, []);
  const party = useMemo(() => <Party />, []);

  if (!open) return null;

  // Касание: короткое — листает (левая треть назад, остальное вперёд), долгое — пауза, свайп — листает.
  const onDown = (event: React.PointerEvent) => {
    const timer = window.setTimeout(() => {
      if (touch.current) { touch.current.held = true; pause(true); }
    }, 260);
    touch.current = { x: event.clientX, y: event.clientY, at: performance.now(), held: false, timer };
  };
  const onUp = (event: React.PointerEvent) => {
    const t = touch.current;
    touch.current = null;
    if (!t) return;
    window.clearTimeout(t.timer);
    const dx = event.clientX - t.x;
    if (t.held) { pause(false); return; }
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(event.clientY - t.y)) step(dx < 0 ? 1 : -1);
    else step(event.clientX < window.innerWidth / 3 ? -1 : 1);
  };
  const onCancel = () => {
    const t = touch.current;
    touch.current = null;
    if (!t) return;
    window.clearTimeout(t.timer);
    if (t.held) pause(false);
  };

  const scene = Math.max(0, STARTS.findLastIndex(s => elapsed >= s));
  const local = elapsed - STARTS[scene];
  const done = elapsed >= TOTAL - 1;
  const show = (i: number) => scene === i || scene === i + 1;
  const cls = (i: number, extra = "") => `intro-scene intro-scene--${i + 1}${scene === i ? " is-active" : " is-past"}${extra}`;

  // «Ручная» камера: лёгкое дыхание кадра поверх запрограммированных движений
  const hand = `translate(${Math.sin(elapsed / 1300) * 5}px, ${Math.cos(elapsed / 1700) * 4}px) rotate(${Math.sin(elapsed / 2100) * 0.25}deg)`;

  // 1. Город: наезд камеры, затем фокус уходит на телефон (город размывается)
  const s1 = scene === 0 ? local : SCENES[0];
  const dolly = easeInOut(prog(s1, 0, 5200));
  const rise = easeOut(prog(s1, 900, 1300));
  const cityCam = `${hand} scale(${1 + dolly * 0.22}) translateY(${dolly * 2}%)`;
  const cityFocus = scene === 0 ? `blur(${rise * 5}px) brightness(${1 - rise * 0.35})` : "blur(6px) brightness(0.6)";

  // Телефон: поднимается в 3D из темноты, печать, отправка
  const typed = scene === 0 ? prompt.slice(0, Math.floor(prog(local, 1900, 2500) * prompt.length)) : prompt;
  const lastChar = typed[typed.length - 1];
  const hitKey = scene === 0 && typed.length > 0 && typed.length < prompt.length ? (lastChar === " " ? -1 : (prompt.charCodeAt(typed.length - 1) * 7) % KEY_COUNT) : -2;
  const sent = scene === 0 ? local > 4600 : true;
  const phoneTilt = scene === 0 ? 1 - rise : 0;
  const phoneStyle: CSSProperties = scene <= 1
    ? { transform: `translateY(${phoneTilt * 70}vh) rotateX(${phoneTilt * 38}deg) rotateY(${(scene === 1 ? easeInOut(prog(local, 0, 1200)) * -14 : 0)}deg) rotateZ(${phoneTilt * -6}deg)`, opacity: scene === 0 ? clamp(rise * 2) : 1 }
    : {};

  // 2. ML: разметка, уверенность, прогноз явки, сборка приглашения
  const ml = scene === 1 ? local : scene > 1 ? SCENES[1] : 0;
  const slots = spans.filter(s => s.slot);
  const marked = Math.floor(prog(ml, 300, 1700) * (slots.length + 0.999));
  const turnout = easeOut(prog(ml, 1600, 1800));
  const cardUp = easeOut(prog(ml, 2900, 900));

  // 3. Карта: наклон, полёт к месту, метка
  const m = scene === 2 ? local : 0;
  const tilt = easeInOut(prog(m, 0, 1600));
  const fly = easeInOut(prog(m, 600, 2400));
  const mapCam = `${hand} perspective(1400px) rotateX(${tilt * 52}deg) rotateZ(${-8 + fly * 14}deg) scale(${0.72 + fly * 1.25})`;
  const pinDrop = m > 2700;
  const query = t("venueTypeLoft");
  const queryTyped = query.slice(0, Math.floor(prog(m, 300, 900) * query.length));

  // 4–5. Друзья и Kaspi
  const s4 = scene === 3 ? prog(local, 1500, 2400) : scene > 3 ? 1 : 0;
  const going = Math.round(easeOut(s4) * 14);
  const s5 = scene === 4 ? easeOut(prog(local, 400, 3200)) : scene > 4 ? 1 : 0;
  const raised = Math.round((s5 * 75000) / 500) * 500;

  // 6. Праздник: медленный отъезд камеры
  const p6 = scene === 5 ? easeOut(prog(local, 0, 6000)) : 0;
  const partyCam = `${hand} scale(${1.18 - p6 * 0.18})`;

  return (
    <div className={`intro${paused ? " is-paused" : ""}`} role="dialog" aria-modal="true" aria-label={t("introLabel")} key={run} data-scene={scene + 1}>
      <div className="intro__stage" aria-hidden="true">
        {/* ── 1. Ночной город ── */}
        {show(0) && (
          <div className={cls(0)} key={`s0-${nav}`}>
            <div className="intro-cam" style={{ transform: cityCam, filter: cityFocus }}>{city}</div>
            <div className="intro-flare" style={{ opacity: 0.35 + dolly * 0.4 }} />
          </div>
        )}

        {/* ── 2. ML: нейросеть и показатели по бокам телефона ── */}
        {show(1) && (
          <div className={cls(1)} key={`s1-${nav}`}>
            <div className="intro-hud intro-hud--left">
              <p className="intro-hud__title"><span className="intro-dot" />{t("draftMl")}</p>
              {net}
            </div>
            <div className="intro-hud intro-hud--right">
              {slots.map((s, i) => (
                <div key={i} className={`intro-conf${i < marked ? " is-on" : ""}`} style={v({ "--c": SLOT_COLOR[s.slot!] })}>
                  <span>{t(SLOT_LABEL[s.slot!])}</span>
                  <b>{i < marked ? `${SLOT_CONF[s.slot!]}%` : "—"}</b>
                  <i><em style={{ transform: `scaleX(${i < marked ? SLOT_CONF[s.slot!] / 100 : 0})` }} /></i>
                </div>
              ))}
              <div className="intro-gauge">
                <svg viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r="50" className="intro-gauge__track" />
                  <circle cx="60" cy="60" r="50" className="intro-gauge__fill" pathLength={1} style={{ strokeDashoffset: 1 - turnout * 0.93 }} />
                </svg>
                <strong>{Math.round(turnout * 14)}<small>/15</small></strong>
                <p>{t("mlPlanTitle")}</p>
              </div>
            </div>
          </div>
        )}

        {/* ── Телефон (сцены 1–2) ── */}
        <div className="intro-phone-wrap">
          <div className={`intro-phone${scene <= 1 ? " is-on" : " is-gone"}${scene === 1 ? " is-ml" : ""}`} style={phoneStyle}>
            <div className="intro-phone__glare" />
            <div className="intro-phone__notch" />
            <div className="intro-phone__screen">
            <div className="intro-phone__bar"><span className="intro-orb-mini" />{BRAND}</div>
            <div className="intro-chat">
              <div className={`intro-bubble${sent ? " is-sent" : ""}`}>
                {scene === 0
                  ? <>{typed}<i className="intro-caret" /></>
                  : spans.map((s, i) => {
                      const idx = s.slot ? slots.indexOf(s) : -1;
                      const on = s.slot && idx < marked;
                      return s.slot
                        ? <mark key={i} className={on ? "is-on" : undefined} style={v({ "--c": SLOT_COLOR[s.slot] })}>{s.text}{on && <sup>{t(SLOT_LABEL[s.slot])}</sup>}</mark>
                        : <span key={i}>{s.text}</span>;
                    })}
              </div>
              {scene === 1 && <div className="intro-scan" />}
            </div>
            <div className="intro-keyboard" style={{ transform: `translateY(${cardUp * 110}%)` }}>
              {KEY_ROWS.map((n, r) => (
                <div key={r} className="intro-keyboard__row">
                  {Array.from({ length: n }, (_, k) => {
                    const idx = KEY_ROWS.slice(0, r).reduce((a, b) => a + b, 0) + k;
                    return <span key={k} className={idx === hitKey ? "is-hit" : undefined} />;
                  })}
                </div>
              ))}
              <div className="intro-keyboard__row">
                <span className="intro-key-wide" />
                <span className={`intro-key-space${hitKey === -1 ? " is-hit" : ""}`} />
                <span className={`intro-key-send${scene === 0 && local > 4400 && local < 4900 ? " is-hit" : ""}`}>
                  <svg viewBox="0 0 24 24" width="16" height="16"><path d="M3 11.5 21 3l-6.5 18-3-7.5L3 11.5Z" fill="currentColor" /></svg>
                </span>
              </div>
            </div>
            <div className="intro-card" style={{ transform: `translateY(${(1 - cardUp) * 120}%)`, opacity: cardUp }}>
              <div className="intro-card__head"><strong>{t("sampleGreeting")}</strong></div>
              <div className="intro-card__body">
                <p className="intro-chip">
                  <svg viewBox="0 0 24 24" width="16" height="16"><rect x="3" y="5" width="18" height="16" rx="3" fill="none" stroke="currentColor" strokeWidth="2.4" /><path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" strokeWidth="2.4" /></svg>
                  {t("sampleDate")}
                </p>
                <p className="intro-chip">
                  <svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 22s7-6.4 7-12a7 7 0 1 0-14 0c0 5.6 7 12 7 12Z" fill="none" stroke="currentColor" strokeWidth="2.4" /><circle cx="12" cy="10" r="2.6" fill="currentColor" /></svg>
                  {t("sampleLocation")}
                </p>
                <p className="intro-chip">{t("dressCode")}: {t("bright")}</p>
                <ul className="intro-items">
                  {(["cake", "balloons", "drinks"] as const).map(k => <li key={k}><span />{t(k)}</li>)}
                </ul>
              </div>
            </div>
            </div>
          </div>
          <div className={`intro-phone__shadow${scene <= 1 ? " is-on" : ""}`} style={{ opacity: scene === 0 ? rise * 0.6 : scene === 1 ? 0.6 : 0 }} />
        </div>

        {/* ── 3. Карта OpenStreetMap ── */}
        {show(2) && (
          <div className={cls(2, pinDrop ? " is-pinned" : "")} key={`s2-${nav}`}>
            <div className="intro-map-cam" style={{ transform: mapCam }}>
              <div className="intro-map-plane">
                {map}
                <div className="intro-pin">
                  <span className="intro-pin__ring" />
                  <span className="intro-pin__ring intro-pin__ring--2" />
                  <span className="intro-pin__shadow" />
                  <span className="intro-pin__body"><i /></span>
                </div>
              </div>
            </div>
            <div className="intro-search">
              <svg viewBox="0 0 24 24" width="20" height="20"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.6" /><path d="m15.5 15.5 5 5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
              <span>{queryTyped}<i className="intro-caret" /></span>
            </div>
            <div className="intro-venue">
              <strong>{t("sampleLocation")}</strong>
              <span>{t("venueTypeLoft")} · {t("sampleDate")}</span>
            </div>
            <p className="intro-attrib">{t("osmAttribution")}</p>
          </div>
        )}

        {/* ── 4. Ссылка разлетается друзьям ── */}
        {show(3) && (
          <div className={cls(3)} key={`s3-${nav}`}>
            <div className="intro-share">
              <div className="intro-host">
                <svg viewBox="0 0 24 24" width="34" height="34"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
                <strong>{going}</strong>
                <span>{t("statusYes")}</span>
              </div>
              {FRIENDS.map((f, i) => {
                const a = (-160 + i * 28) * (Math.PI / 180);
                const x = Math.cos(a) * 40;
                const y = Math.sin(a) * 34;
                return (
                  <div key={i} className="intro-mate" style={v({ "--x": `${x}vmin`, "--y": `${y}vmin`, "--i": i })}>
                    <span className="intro-link-x"><span className="intro-link-y" /></span>
                    <div className="intro-mate__phone">
                      <div className="intro-mate__note"><b>{BRAND}</b>{t("sampleGreeting")}</div>
                      <div className="intro-mate__face" style={{ background: f.color }}>{f.letter}</div>
                      <span className={`intro-mate__badge intro-mate__badge--${f.answer}`}>
                        {f.answer === "yes"
                          ? <svg viewBox="0 0 24 24" width="16" height="16"><path d="m5 12.5 4.5 4.5L19 7" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                          : <svg viewBox="0 0 24 24" width="16" height="16"><circle cx="6" cy="12" r="2.2" fill="currentColor" /><circle cx="12" cy="12" r="2.2" fill="currentColor" /><circle cx="18" cy="12" r="2.2" fill="currentColor" /></svg>}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── 5. Сбор через Kaspi ── */}
        {show(4) && (
          <div className={cls(4)} key={`s4-${nav}`}>
            <div className="intro-kaspi" style={{ transform: `${hand} rotateX(${(1 - s5) * 14}deg) rotateY(${(1 - s5) * -18}deg)` }}>
              <div className="intro-kaspi__head">Kaspi</div>
              <p className="intro-kaspi__label">{t("raised")}</p>
              <p className="intro-kaspi__sum">{formatMoney(raised, locale)}</p>
              <div className="intro-kaspi__bar"><span style={{ transform: `scaleX(${s5})` }} /></div>
              <div className="intro-kaspi__shine" />
            </div>
            {Array.from({ length: 14 }, (_, i) => (
              <span key={i} className="intro-coin" style={v({ "--i": i, "--x": `${(seeded(i, 70) - 0.5) * 46}vmin`, "--d": `${0.3 + i * 0.2}s` })}><i>₸</i></span>
            ))}
            {FRIENDS.slice(0, 5).map((f, i) => (
              <span key={i} className="intro-toast" style={v({ "--i": i, "--x": `${(i - 2) * 17}vmin` })}>
                <b style={{ background: f.color }}>{f.letter}</b>+{formatMoney(5000 + i * 2500, locale)}
              </span>
            ))}
          </div>
        )}

        {/* ── 6. Праздник ── */}
        {show(5) && (
          <div className={cls(5)} key={`s5-${nav}`}>
            <div className="intro-cam" style={{ transform: partyCam }}>
              {party}
              <div className="intro-crowd">
                {PALETTE.map((color, i) => (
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
            <p className="intro-logo">{BRAND}</p>
          </div>
        )}
      </div>

      {/* Плёнка: виньетка, зерно, «киношные» полосы в начале */}
      <div className="intro__vignette" aria-hidden="true" />
      <div className="intro__grain" aria-hidden="true" />
      <div className="intro__letterbox" aria-hidden="true" />
      <div className="intro__flash" key={`f${scene}-${nav}`} aria-hidden="true" />

      {/* Зона касаний поверх кадра, как в сторис */}
      <div className="intro__tap" aria-hidden="true" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={onCancel} onPointerLeave={onCancel} onContextMenu={e => e.preventDefault()} />

      <div className="intro__progress">
        {SCENES.map((d, i) => (
          <button key={i} type="button" className="intro__bar" onClick={() => seek(STARTS[i])} aria-label={t("introGoTo", { n: i + 1 })} aria-current={scene === i ? "step" : undefined}>
            <span style={{ transform: `scaleX(${clamp((elapsed - STARTS[i]) / d)})` }} />
          </button>
        ))}
      </div>
      <div className="intro__top">
        <button type="button" className="intro__round" onClick={() => pause(!paused)} aria-label={paused ? t("introPlay") : t("introPause")} aria-pressed={paused}>
          {paused
            ? <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 4.5v15l13-7.5-13-7.5Z" fill="currentColor" /></svg>
            : <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="6" y="4.5" width="4" height="15" rx="1.5" fill="currentColor" /><rect x="14" y="4.5" width="4" height="15" rx="1.5" fill="currentColor" /></svg>}
        </button>
        <button ref={closeButton} type="button" className="intro__skip" onClick={close}>
          {done ? t("introToSite") : t("introSkip")}
        </button>
      </div>
      <button type="button" className="intro__nav intro__nav--prev" onClick={() => step(-1)} aria-label={t("introPrev")} disabled={scene === 0 && local < 1200}>
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      <button type="button" className="intro__nav intro__nav--next" onClick={() => step(1)} aria-label={done ? t("introToSite") : t("introNext")}>
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {paused && <div className="intro__paused" aria-hidden="true"><svg viewBox="0 0 24 24" width="34" height="34"><rect x="6" y="4.5" width="4" height="15" rx="1.5" fill="currentColor" /><rect x="14" y="4.5" width="4" height="15" rx="1.5" fill="currentColor" /></svg></div>}

      <div className="intro__caption" key={`c${scene}-${nav}`}>
        <span className="intro__step">{String(scene + 1).padStart(2, "0")} / {String(SCENES.length).padStart(2, "0")}</span>
        <p className={scene === 5 ? "intro__finale" : undefined}>{t(STEP_KEYS[scene])}</p>
        {scene === 5 && (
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
