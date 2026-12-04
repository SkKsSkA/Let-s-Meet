/**
 * Клиент Supabase для браузера. Библиотека (~70 КБ) не входит в первую загрузку страницы:
 * она догружается в фоне, как только браузер освободился после показа страницы,
 * поэтому к первому нажатию («Я приду», взнос, вход) она уже готова и задержки нет.
 */
export const supabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

let sdk: Promise<typeof import("@supabase/ssr")> | null = null;
const loadSdk = () => (sdk ??= import("@supabase/ssr").catch((error) => { sdk = null; throw error; }));

// Фоновая догрузка: в браузере, после показа страницы, когда нет срочной работы.
if (typeof window !== "undefined" && supabaseConfigured) {
  const warm = () => void loadSdk().catch(() => {});
  if ("requestIdleCallback" in window) window.requestIdleCallback(warm, { timeout: 3000 });
  else setTimeout(warm, 1500);
}

export async function loadBrowserSupabase() {
  if (!supabaseConfigured) return null;
  const { createBrowserClient } = await loadSdk();
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL as string,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
  );
}
