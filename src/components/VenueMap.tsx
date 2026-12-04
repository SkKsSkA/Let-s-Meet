"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { useLocale } from "./LocaleProvider";

/** Большая карта (Leaflet) грузится только при нажатии «Увеличить карту». */
const VenueBigMap = dynamic(() => import("./VenueBigMap"), { ssr: false });
const preloadBigMap = () => { void import("./VenueBigMap").catch(() => {}); void import("leaflet").catch(() => {}); };

type Point = { lat: number; lng: number };

function valid(lat?: number | null, lng?: number | null): Point | null {
  return lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? { lat, lng }
    : null;
}

/** Встроенная карта OpenStreetMap с меткой: её можно двигать и приближать. Без ключей и библиотек. */
function embedUrl({ lat, lng }: Point) {
  const dLat = 0.0035, dLng = 0.006; // маленькое окно ≈ 800 × 700 м вокруг точки
  const bbox = [lng - dLng, lat - dLat, lng + dLng, lat + dLat].map((n) => n.toFixed(6)).join(",");
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

/**
 * Мини-карта места встречи (приглашение и карточка плана агента) с кнопкой «Увеличить карту»:
 * открывается окно в 2–3 раза больше, поверх страницы (Esc, «Закрыть» или клик мимо окна),
 * а над точкой — подпись с названием и адресом места.
 * Есть координаты — показываем сразу. Нет, а geocode=true — один раз спрашиваем /api/map?format=json,
 * и только когда блок появился на экране, чтобы не тратить общий лимит Nominatim.
 */
export function VenueMap({
  name, address, lat, lng, geocode = true,
}: { name: string; address: string; lat?: number | null; lng?: number | null; geocode?: boolean }) {
  const { t } = useLocale();
  const box = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const given = valid(lat, lng);
  const [found, setFound] = useState<Point | null>(null);
  const [visible, setVisible] = useState(false);
  const [big, setBig] = useState(false);
  const point = given ?? found;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); io.disconnect(); }
    }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (given || found || !geocode || !visible || (!name && !address)) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ name, address, format: "json" });
    fetch(`/api/map?${params}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { point?: Point | null } | null) => setFound(valid(data?.point?.lat, data?.point?.lng)))
      .catch(() => {});
    return () => controller.abort();
  }, [given, found, geocode, visible, name, address]);

  const title = [name, address].filter(Boolean).join(", ") || t("mapPreview");

  return (
    <div ref={box}>
      {point && visible && (
        <>
          <div className="venue-map">
            <iframe title={t("mapPreview")} src={embedUrl(point)} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
            <button
              type="button"
              className="venue-map__expand"
              // Наведение или фокус — начинаем грузить большую карту заранее, чтобы окно открылось сразу
              onPointerEnter={preloadBigMap}
              onFocus={preloadBigMap}
              onClick={() => { setBig(true); dialog.current?.showModal(); }}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" /></svg>
              {t("mapExpand")}
            </button>
          </div>
          <dialog
            ref={dialog}
            className="venue-map-dialog"
            aria-label={title}
            onClose={() => setBig(false)}
            onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}
          >
            {/* Карта создаётся только в открытом окне: в скрытом она не знает своего размера */}
            {big && <VenueBigMap lat={point.lat} lng={point.lng} name={name} address={address} />}
            <button type="button" className="chip venue-map-dialog__close bg-white" onClick={() => dialog.current?.close()}>
              {t("mapClose")}
            </button>
          </dialog>
        </>
      )}
    </div>
  );
}
