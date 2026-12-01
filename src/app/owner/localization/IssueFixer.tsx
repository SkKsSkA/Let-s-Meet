"use client";

import { useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import type { MessageKey } from "@/lib/i18n";
import { RULES, type CatalogLocale, type Issue } from "@/lib/qazlingua/rules";

type Source = "gemini" | "auto" | "manual";

export function IssueFixer({ locale, msgKey, current, autoFix }: { locale: CatalogLocale; msgKey: string; current: string; autoFix?: string }) {
  const { locale: ui, t } = useLocale();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(autoFix ?? current);
  const [source, setSource] = useState<Source>(autoFix ? "auto" : "manual");
  const [explanation, setExplanation] = useState("");
  const [left, setLeft] = useState<Issue[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<MessageKey | "">("");

  async function call(payload: Record<string, unknown>) {
    const res = await fetch("/api/owner/localization", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ locale, key: msgKey, ...payload }),
    });
    return { ok: res.ok, data: (await res.json().catch(() => ({}))) as { error?: string; text?: string; explanation?: string; issues?: Issue[] } };
  }

  async function suggest() {
    setBusy(true);
    setMessage("");
    try {
      const { ok, data } = await call({ action: "suggest" });
      if (ok && data.text) {
        setText(data.text);
        setSource("gemini");
        setExplanation(data.explanation ?? "");
        setLeft(data.issues ?? []);
      } else setMessage(data.error === "no_gemini" ? "qlNoGemini" : "qlSuggestFailed");
    } catch {
      setMessage("qlSuggestFailed");
    } finally {
      setBusy(false);
    }
  }

  async function recheck(value: string) {
    if (!value.trim()) return;
    const { ok, data } = await call({ action: "recheck", text: value }).catch(() => ({ ok: false, data: {} as { issues?: Issue[] } }));
    if (ok) setLeft(data.issues ?? []);
  }

  async function review(status: "approved" | "rejected") {
    setBusy(true);
    try {
      const { ok } = await call({ action: "review", text, source, status });
      setMessage(ok ? "qlSaved" : "qlSaveFailed");
    } catch {
      setMessage("qlSaveFailed");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className="btn-mint mt-3" onClick={() => setOpen(true)}>
        {t("qlSuggest")}
      </button>
    );
  }

  return (
    <div className="mt-3 space-y-3">
      <label className="block font-semibold" htmlFor={`fix-${locale}-${msgKey}`}>{t("qlProposed")}</label>
      <textarea
        id={`fix-${locale}-${msgKey}`}
        lang={locale}
        className="min-h-[96px] w-full rounded-2xl border-2 border-ink bg-white p-3 text-base"
        value={text}
        onChange={event => { setText(event.target.value); setSource("manual"); }}
        onBlur={event => recheck(event.target.value)}
      />
      {explanation && <p className="text-sm">Gemini: {explanation}</p>}
      {left && (
        <p role="status" className="text-sm font-semibold">
          {left.length ? t("qlRecheck", { count: left.length }) : t("qlRecheckOk")}
          {left.length > 0 && ` — ${[...new Set(left.map(i => RULES[i.rule].title[ui]))].join("; ")}`}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn-sun" disabled={busy} onClick={suggest}>
          {busy ? t("qlSuggesting") : t("qlSuggest")}
        </button>
        <button type="button" className="btn-dark" disabled={busy || !text.trim() || text === current} onClick={() => review("approved")}>
          {t("qlApprove")}
        </button>
        <button type="button" className="btn-mint" disabled={busy} onClick={() => review("rejected")}>
          {t("qlRejectFix")}
        </button>
      </div>
      {message && <p role={message === "qlSaved" ? "status" : "alert"} className="font-semibold">{t(message)}</p>}
    </div>
  );
}
