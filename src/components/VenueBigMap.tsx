"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

/**
 * Большая карта места на Leaflet + плитки OpenStreetMap. В отличие от встроенного окна
 * openstreetmap.org, здесь над точкой можно поставить свою подпись: название и адрес.
 * Модуль грузится только при открытии большой карты (next/dynamic в VenueMap).
 * Плитки tile.openstreetmap.org: бесплатно, с обязательной подписью © OpenStreetMap
 * (https://operations.osmfoundation.org/policies/tiles/).
 */
export default function VenueBigMap({ lat, lng, name, address }: { lat: number; lng: number; name: string; address: string }) {
  const el = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let map: import("leaflet").Map | undefined;
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled || !el.current) return;
      map = L.map(el.current, { center: [lat, lng], zoom: 17, zoomControl: true });
      map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      }).addTo(map);

      // Своя метка без картинок-иконок: кружок в цветах сайта
      const pin = L.divIcon({ className: "big-map-pin", html: "<span></span>", iconSize: [28, 28], iconAnchor: [14, 14] });
      const label = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = name || address;
      label.append(title);
      if (name && address) {
        const line = document.createElement("span");
        line.textContent = address;
        label.append(line);
      }
      L.marker([lat, lng], { icon: pin, keyboard: false })
        .addTo(map)
        .bindTooltip(label, { permanent: true, direction: "top", offset: [0, -16], className: "big-map-label" });
      // Окно только что открылось: Leaflet должен пересчитать размер
      requestAnimationFrame(() => map?.invalidateSize());
    });
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [lat, lng, name, address]);

  return <div ref={el} className="big-map" />;
}
