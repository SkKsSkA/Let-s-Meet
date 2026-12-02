"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useLocale } from "./LocaleProvider";
import { getGuestKey } from "@/lib/guest";
import type { MessageKey } from "@/lib/i18n";

export function EventAlbum({ slug, canUpload = false, manage = false }: {
  slug: string; canUpload?: boolean; manage?: boolean;
}) {
  const { t } = useLocale();
  const fileId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<{ id: string; url: string }[]>();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<MessageKey | "">("");
  const endpoint = `/api/album/${slug}`;

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch(endpoint, { signal });
      if (!res.ok) throw new Error("Album unavailable");
      const data = await res.json() as { photos: { id: string; url: string }[] };
      if (!signal?.aborted) setPhotos(data.photos);
    } catch {
      if (!signal?.aborted) setNotice("albumFailed");
    }
  }, [endpoint]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    const refresh = window.setInterval(() => void load(controller.signal), 8 * 60_000);
    return () => { controller.abort(); window.clearInterval(refresh); };
  }, [load]);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) return;
    setNotice("");
    if (file.size > 3 * 1024 * 1024) return setNotice("albumFileLimit");
    setBusy(true);
    try {
      const body = new FormData();
      body.set("photo", file);
      body.set("guestKey", getGuestKey());
      const result = await fetch(endpoint, { method: "POST", body });
      if (!result.ok) {
        setNotice(result.status === 409 ? "albumQuota" : result.status === 415 ? "albumFileLimit" : "albumFailed");
        return;
      }
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      await load();
    } catch {
      setNotice("albumFailed");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (busy || !window.confirm(t("albumRemoveConfirm"))) return;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(`${endpoint}?id=${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Delete failed");
      setPhotos(previous => previous?.filter(photo => photo.id !== id));
    } catch {
      setNotice("albumFailed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card bg-sky lg:col-span-2">
      <h2 className="h-display">{t("eventAlbum")}</h2>
      {notice && <p role="alert" className="mt-2 font-semibold">{t(notice)}</p>}
      {photos?.length === 0 && <p className="mt-2">{t("albumEmpty")}</p>}
      {photos && photos.length > 0 && (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((photo, index) => (
            <li key={photo.id}>
              <a href={photo.url} target="_blank" rel="noreferrer" className="block">
                {/* eslint-disable-next-line @next/next/no-img-element -- private, short-lived signed source */}
                <img loading="lazy" decoding="async" src={photo.url} alt={t("albumPhoto", { number: index + 1 })}
                  className="aspect-square w-full rounded-xl border-2 border-ink object-cover" />
              </a>
              {manage && <button type="button" className="chip mt-2 bg-white" disabled={busy} onClick={() => void remove(photo.id)}>
                {t("albumRemove")}
              </button>}
            </li>
          ))}
        </ul>
      )}
      {canUpload ? (
        <form onSubmit={upload} className="mt-4 space-y-2">
          <label htmlFor={fileId} className="block font-bold">{t("albumChoose")}</label>
          <input ref={fileInput} id={fileId} type="file" accept="image/jpeg,image/png,image/webp"
            disabled={busy} onChange={event => setFile(event.target.files?.[0] ?? null)} className="block max-w-full" />
          <p className="text-sm">{t("albumPrivacy")}</p>
          <button className="btn-sun disabled:opacity-60" disabled={busy || !file}>
            {t(busy ? "saving" : "albumUpload")}
          </button>
        </form>
      ) : !manage && <p className="mt-3">{t("albumReplyFirst")}</p>}
    </section>
  );
}
