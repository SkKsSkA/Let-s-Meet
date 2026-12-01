import type { CelebrationKind } from "./celebrate";

/**
 * Конфетти и тост грузятся только в момент праздника, а не вместе со страницей.
 * Сигнатура та же, что у celebrate() из ./celebrate.
 */
export function celebrate(kind: CelebrationKind, message?: string, origin?: { x: number; y: number }) {
  void import("./celebrate").then((m) => m.celebrate(kind, message, origin));
}
