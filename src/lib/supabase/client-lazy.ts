/**
 * Клиент Supabase для браузера, который подгружается при первом действии
 * (ответ гостя, взнос, вход), а не вместе со страницей. Библиотека весит ~70 КБ,
 * поэтому приглашение и формы открываются быстрее.
 */
export const supabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

export async function loadBrowserSupabase() {
  if (!supabaseConfigured) return null;
  const { createBrowserClient } = await import("@supabase/ssr");
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL as string,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
  );
}
