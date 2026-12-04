import "server-only";
import { KINDS } from "@/lib/format";
import { getAdminSupabase } from "@/lib/supabase/admin";
import type { LearnedKind } from "./open-kinds";

/**
 * «Обучение» ML-агента новым форматам на встречах пользователей.
 *
 * Когда организатор вписывает свой тип встречи («Квиз», «Пляжный волейбол»), он сохраняется
 * в events.kind. Здесь эти типы собираются из базы, и агент начинает узнавать их во фразах.
 * Приватность: агент видит только название типа и сколько раз он встречался — без названий
 * встреч, гостей и адресов. Чужой тип становится общим, только если его вписали минимум
 * 2 разных организатора (так в подсказки не попадут личные типы вроде «ДР Айгерим»);
 * свои типы организатору подсказываются сразу.
 * Список обновляется раз в 10 минут.
 */
type Entry = { label: string; count: number; hosts: Set<string> };

const TTL_MS = 10 * 60 * 1000;
let cached: { at: number; entries: Entry[] } | null = null;
let loading: Promise<Entry[]> | null = null;

const key = (s: string) => s.toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();

async function load(): Promise<Entry[]> {
  const admin = getAdminSupabase();
  if (!admin) return [];
  const { data, error } = await admin
    .from("events")
    .select("kind, host_id")
    .not("kind", "in", `(${KINDS.map((k) => `"${k}"`).join(",")})`)
    .order("created_at", { ascending: false })
    .limit(5000)
    .abortSignal(AbortSignal.timeout(2500));
  if (error || !data) return [];

  const byKey = new Map<string, { variants: Map<string, number>; count: number; hosts: Set<string> }>();
  for (const row of data as { kind: string | null; host_id: string }[]) {
    const label = (row.kind ?? "").replace(/\s+/g, " ").trim();
    if (label.length < 3 || label.length > 40 || !/\p{L}{3}/u.test(label)) continue;
    const k = key(label);
    const item = byKey.get(k) ?? { variants: new Map(), count: 0, hosts: new Set() };
    item.variants.set(label, (item.variants.get(label) ?? 0) + 1);
    item.count += 1;
    item.hosts.add(row.host_id);
    byKey.set(k, item);
  }
  return [...byKey.values()].map((item) => ({
    // Самое частое написание: «Квиз», а не «квиз» или «КВИЗ»
    label: [...item.variants.entries()].sort((a, b) => b[1] - a[1])[0][0],
    count: item.count,
    hosts: item.hosts,
  }));
}

export async function learnedKindsFor(organizerId: string | undefined): Promise<LearnedKind[]> {
  if (!cached || Date.now() - cached.at > TTL_MS) {
    loading ??= load().finally(() => { loading = null; });
    try {
      cached = { at: Date.now(), entries: await loading };
    } catch {
      cached = { at: Date.now(), entries: [] };
    }
  }
  return cached.entries
    .filter((e) => e.hosts.size >= 2 || (organizerId != null && e.hosts.has(organizerId)))
    .map((e) => ({ kind: e.label, count: e.count }));
}
