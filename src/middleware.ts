import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { readSessionClaims, sessionFresh } from "@/lib/supabase/session";

type CookieToSet = { name: string; value: string; options: CookieOptions };

/**
 * Обновляет сессию организатора, когда её токен скоро истечёт. Без настроенного Supabase ничего не делает.
 * Раньше здесь был запрос в Supabase Auth на КАЖДЫЙ переход — это давало заметную задержку.
 */
export async function middleware(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let response = NextResponse.next({ request });
  if (!url || !key) return response;
  // Гость без сессии (большинство открытий приглашений): обновлять нечего, к Supabase не ходим.
  if (!request.cookies.getAll().some(({ name }) => name.startsWith("sb-") && name.includes("-auth-token"))) {
    return response;
  }
  // Токен действителен ещё 5+ минут — обновлять нечего, в сеть не ходим.
  // (Проверку, кто это, делают getUser() на защищённых страницах и RLS в базе.)
  if (sessionFresh(readSessionClaims(request.cookies.getAll()), 300)) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(list: CookieToSet[]) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  await supabase.auth.getUser();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|fonts/|favicon.ico|icon.png|apple-icon.png|sw.js|manifest.webmanifest).*)"],
};
