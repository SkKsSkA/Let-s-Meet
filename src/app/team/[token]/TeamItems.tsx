"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/LocaleProvider";
import { loadBrowserSupabase } from "@/lib/supabase/client-lazy";
import type { BringItemRow } from "@/lib/types";

export function TeamItems({ token, items }: { token: string; items: BringItemRow[] }) {
  const { t } = useLocale();
  const router = useRouter();
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function change(id: string | null) {
    if (busy || (!id && !label.trim())) return;
    setBusy(true);
    setFailed(false);
    try {
      const db = await loadBrowserSupabase();
      if (!db) throw new Error("Unavailable");
      const { error } = await db.rpc("team_edit_item", { p_token: token, p_item_id: id, p_label: id ? null : label });
      if (error) throw error;
      if (!id) setLabel("");
      router.refresh();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void change(null);
  }

  return (
    <section className="card bg-mint">
      <h2 className="h-display">{t("teamItems")}</h2>
      <ul className="mt-3 divide-y divide-ink/20">
        {items.map(item => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>{item.label}{item.taken_by ? ` · ${item.taken_by}` : ""}</span>
            <button type="button" className="chip bg-white" disabled={busy} onClick={() => void change(item.id)}>{t("teamRemoveItem")}</button>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 font-bold">{t("teamItemLabel")}
          <input required maxLength={80} value={label} onChange={event => setLabel(event.target.value)} className="field mt-1" />
        </label>
        <button className="btn-sun" disabled={busy}>{t("teamAddItem")}</button>
      </form>
      {failed && <p role="alert" className="mt-2">{t("saveFailed")}</p>}
    </section>
  );
}
