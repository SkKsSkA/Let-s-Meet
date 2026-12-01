"use client";

/**
 * Праздничная анимация поверх страницы: конфетти, воздушные шары и монеты ₸.
 * Холст вешается прямо на <body>, поэтому анимация не обрывается при переходе
 * на другую страницу (например, после создания встречи — в панель организатора).
 * Без библиотек; при «уменьшении движения» в системе — только короткое сообщение.
 */

export type CelebrationKind = "created" | "money" | "yes";

const COLORS = ["#c4ff3b", "#ff6a3c", "#b6a4ff", "#bee85c", "#ffb29b", "#967cff"];
const INK = "#130b35";

interface Confetti { kind: "confetti"; x: number; y: number; vx: number; vy: number; rot: number; vr: number; w: number; h: number; color: string; tilt: number }
interface Balloon { kind: "balloon"; x: number; y: number; vy: number; r: number; color: string; phase: number; sway: number }
interface Coin { kind: "coin"; x: number; y: number; vy: number; vx: number; r: number; spin: number; vs: number }
type Particle = Confetti | Balloon | Coin;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

function burst(list: Particle[], x: number, y: number, count: number, power: number) {
  for (let i = 0; i < count; i++) {
    const angle = rand(-Math.PI * 0.95, -Math.PI * 0.05);
    const speed = rand(power * 0.45, power);
    list.push({
      kind: "confetti", x, y,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      rot: rand(0, Math.PI * 2), vr: rand(-0.3, 0.3),
      w: rand(7, 13), h: rand(10, 18), color: pick(COLORS), tilt: rand(0, Math.PI * 2),
    });
  }
}

function balloons(list: Particle[], width: number, height: number, count: number) {
  for (let i = 0; i < count; i++) {
    list.push({
      kind: "balloon", x: rand(width * 0.05, width * 0.95), y: height + rand(40, height * 0.6),
      vy: rand(2.2, 4.2), r: rand(22, 38), color: pick(COLORS), phase: rand(0, Math.PI * 2), sway: rand(0.6, 1.4),
    });
  }
}

function coins(list: Particle[], width: number, count: number) {
  for (let i = 0; i < count; i++) {
    list.push({ kind: "coin", x: rand(width * 0.1, width * 0.9), y: rand(-400, -30), vx: rand(-0.6, 0.6), vy: rand(2, 5), r: rand(13, 20), spin: rand(0, Math.PI), vs: rand(0.08, 0.18) });
  }
}

function drawBalloon(ctx: CanvasRenderingContext2D, b: Balloon, t: number) {
  const x = b.x + Math.sin(t / 420 + b.phase) * 14 * b.sway;
  ctx.save();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(255, 255, 255,0.8)";
  ctx.beginPath();
  ctx.moveTo(x, b.y + b.r * 1.2);
  ctx.bezierCurveTo(x - 10, b.y + b.r * 1.9, x + 10, b.y + b.r * 2.4, x - 4, b.y + b.r * 3.2);
  ctx.stroke();
  ctx.fillStyle = b.color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(x, b.y, b.r, b.r * 1.18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 5, b.y + b.r * 1.25);
  ctx.lineTo(x + 5, b.y + b.r * 1.25);
  ctx.lineTo(x, b.y + b.r * 1.12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 255, 255,0.55)";
  ctx.beginPath();
  ctx.ellipse(x - b.r * 0.38, b.y - b.r * 0.45, b.r * 0.16, b.r * 0.28, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCoin(ctx: CanvasRenderingContext2D, c: Coin) {
  const squash = Math.abs(Math.cos(c.spin));
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(Math.max(squash, 0.12), 1);
  ctx.fillStyle = "#c4ff3b";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, c.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, c.r * 0.72, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(19, 11, 53,0.35)";
  ctx.stroke();
  if (squash > 0.45) {
    ctx.fillStyle = INK;
    ctx.font = `800 ${Math.round(c.r * 1.05)}px "LM Sans", Montserrat, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("₸", 0, 1);
  }
  ctx.restore();
}

let running = false;

export function celebrate(kind: CelebrationKind, message?: string, origin?: { x: number; y: number }) {
  if (typeof window === "undefined") return;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (message) toast(message, kind);
  if (reduce || running) return;
  running = true;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "lm-celebrate";
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) { canvas.remove(); running = false; return; }
  ctx.scale(dpr, dpr);

  const list: Particle[] = [];
  const small = width < 640;
  if (kind === "yes") {
    burst(list, origin?.x ?? width / 2, origin?.y ?? height * 0.7, small ? 70 : 110, 17);
  } else {
    burst(list, width * 0.15, height * 0.95, small ? 70 : 120, 24);
    burst(list, width * 0.85, height * 0.95, small ? 70 : 120, 24);
    balloons(list, width, height, small ? 9 : 16);
    if (kind === "money") coins(list, width, small ? 22 : 40);
    // Вторая волна конфетти — чуть позже, сверху.
    setTimeout(() => burst(list, width / 2, height * 0.35, small ? 60 : 100, 20), 650);
  }

  const start = performance.now();
  const duration = kind === "yes" ? 2600 : 5200;
  let last = start;
  const frame = (now: number) => {
    const dt = Math.min((now - last) / 16.7, 3);
    last = now;
    const elapsed = now - start;
    ctx.clearRect(0, 0, width, height);
    const fade = Math.min(1, Math.max(0, (duration - elapsed) / 700));
    ctx.globalAlpha = fade;
    for (const p of list) {
      if (p.kind === "confetti") {
        p.vy += 0.42 * dt;
        p.vx *= 0.985 ** dt;
        p.vy *= 0.985 ** dt;
        p.x += p.vx * dt + Math.sin(elapsed / 300 + p.tilt) * 0.8;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(elapsed / 180 + p.tilt));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      } else if (p.kind === "balloon") {
        p.y -= p.vy * dt;
        drawBalloon(ctx, p, elapsed);
      } else {
        p.vy += 0.18 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.spin += p.vs * dt;
        drawCoin(ctx, p);
      }
    }
    if (elapsed < duration) requestAnimationFrame(frame);
    else { canvas.remove(); running = false; }
  };
  requestAnimationFrame(frame);
}

function toast(message: string, kind: CelebrationKind) {
  document.querySelector(".lm-toast")?.remove();
  const el = document.createElement("div");
  el.className = `lm-toast lm-toast--${kind}`;
  el.setAttribute("role", "status");
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add("lm-toast--out"), kind === "yes" ? 2200 : 3800);
  setTimeout(() => el.remove(), kind === "yes" ? 2700 : 4300);
}
