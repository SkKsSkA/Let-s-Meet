"use client";

import { useState, type FormEvent } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { loadBrowserSupabase } from "@/lib/supabase/client-lazy";
import type { MessageKey } from "@/lib/i18n";

export type TeamInvite = { token: string; invitee_email: string; role: "guests" | "items" };

export function EventTeam({ eventId, initial }: { eventId: string; initial: TeamInvite[] }) {
  const { t } = useLocale();
  const [invites, setInvites] = useState(initial);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TeamInvite["role"]>("guests");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<MessageKey | "">("");

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      const db = await loadBrowserSupabase();
      if (!db) throw new Error("Unavailable");
      const invitee_email = email.trim().toLowerCase();
      const existing = invites.find(invite => invite.invitee_email === invitee_email && invite.role === role);
      if (existing) {
        setNotice("teamAlreadyInvited");
        return;
      }
      const { data, error } = await db.from("event_team_invites").insert({ event_id: eventId, invitee_email, role })
        .select("token,invitee_email,role").single();
      if (error || !data) throw error ?? new Error("Unavailable");
      setInvites(previous => [...previous, data as TeamInvite]);
      setEmail("");
      setNotice("teamCreated");
    } catch {
      setNotice("teamFailed");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(invite: TeamInvite) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      const db = await loadBrowserSupabase();
      if (!db) throw new Error("Unavailable");
      const { error } = await db.from("event_team_invites").delete().eq("event_id", eventId).eq("token", invite.token);
      if (error) throw error;
      setInvites(previous => previous.filter(row => row.token !== invite.token));
      setNotice("teamRevoked");
    } catch {
      setNotice("teamFailed");
    } finally {
      setBusy(false);
    }
  }

  async function copy(token: string) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/team/${token}`);
      setNotice("teamLinkCopied");
    } catch {
      setNotice("copyLinkFailed");
    }
  }

  return (
    <section className="card mt-5 bg-violet">
      <h2 className="h-display text-base">{t("teamTitle")}</h2>
      <p className="mt-2">{t("teamHint")}</p>
      <form onSubmit={add} className="mt-3 flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 basis-40 font-bold">
          {t("teamEmail")}
          <input type="email" required maxLength={254} value={email} autoComplete="off"
            onChange={event => setEmail(event.target.value)} className="field mt-1" />
        </label>
        <label className="min-w-0 flex-1 basis-40 font-bold">
          {t("teamRole")}
          <select className="field mt-1" value={role} onChange={event => setRole(event.target.value === "items" ? "items" : "guests")}>
            <option value="guests">{t("teamGuests")}</option>
            <option value="items">{t("teamItems")}</option>
          </select>
        </label>
        <button className="btn-sun disabled:opacity-60" disabled={busy}>{t("teamInvite")}</button>
      </form>
      {notice && <p role="status" className="mt-2 font-semibold">{t(notice)}</p>}
      {invites.length > 0 && (
        <ul className="mt-3 divide-y divide-ink/20">
          {invites.map(invite => (
            <li key={invite.token} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <p className="min-w-0 break-all">
                <strong>{invite.invitee_email}</strong><br />{t(invite.role === "guests" ? "teamGuests" : "teamItems")}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="chip bg-white" onClick={() => void copy(invite.token)}>{t("teamCopyInvite")}</button>
                <button type="button" className="chip bg-transparent" disabled={busy} onClick={() => void revoke(invite)}>{t("teamRevoke")}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
