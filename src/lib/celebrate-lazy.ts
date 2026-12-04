import type { CelebrationKind } from "./celebrate";

/**
 * Конфетти и тост не входят в первую загрузку страницы: модуль догружается в фоне,
 * когда браузер свободен, чтобы в момент праздника сработать сразу.
 * Сигнатура та же, что у celebrate() из ./celebrate.
 */
let mod: Promise<typeof import("./celebrate")> | null = null;
const load = () => (mod ??= import("./celebrate").catch((error) => { mod = null; throw error; }));

if (typeof window !== "undefined") {
  const warm = () => void load().catch(() => {});
  if ("requestIdleCallback" in window) window.requestIdleCallback(warm, { timeout: 5000 });
  else setTimeout(warm, 2500);
}

export function celebrate(kind: CelebrationKind, message?: string, origin?: { x: number; y: number }) {
  void load().then((m) => m.celebrate(kind, message, origin)).catch(() => {});
}
