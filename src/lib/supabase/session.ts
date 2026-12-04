/**
 * Быстрое чтение сессии Supabase из cookie — без запроса в сеть.
 *
 * Cookie `sb-<проект>-auth-token` (иногда разбита на части .0, .1…) содержит JSON с access_token.
 * Здесь токен только РАСКОДИРУЕТСЯ, подпись не проверяется. Поэтому годится лишь для двух вещей:
 *   - решить, показывать ли в шапке «Мои встречи / Выйти» (просто внешний вид);
 *   - понять в middleware, пора ли обновлять сессию.
 * Доступ к данным по-прежнему проверяют getUser() на защищённых страницах и RLS в базе.
 */
type CookieLike = { name: string; value: string };
export type SessionClaims = { sub: string; exp: number };

function decodeBase64(text: string): string {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  // atob есть и в браузере, и в Node 18+, и в Edge-окружении middleware
  return new TextDecoder().decode(Uint8Array.from(atob(padded), (c) => c.charCodeAt(0)));
}

export function readSessionClaims(cookies: CookieLike[]): SessionClaims | null {
  const parts = cookies
    .filter(({ name }) => /^sb-.+-auth-token(\.\d+)?$/.test(name))
    .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  if (!parts.length) return null;
  try {
    let raw = parts.map((p) => p.value).join("");
    if (raw.startsWith("base64-")) raw = decodeBase64(raw.slice(7));
    const session = JSON.parse(raw) as { access_token?: string } | [string];
    const token = Array.isArray(session) ? session[0] : session.access_token;
    if (!token) return null;
    const payload = JSON.parse(decodeBase64(token.split(".")[1] ?? "")) as { sub?: unknown; exp?: unknown };
    return typeof payload.sub === "string" && typeof payload.exp === "number" ? { sub: payload.sub, exp: payload.exp } : null;
  } catch {
    return null;
  }
}

/** Сессия есть и токен ещё не истёк (с запасом marginSec секунд). */
export function sessionFresh(claims: SessionClaims | null, marginSec = 0): boolean {
  return Boolean(claims && claims.exp - marginSec > Date.now() / 1000);
}
