"use client";

import { useEffect, useId, useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { VENUE_QUERY_LIMIT, type VenuePlace } from "@/lib/places";

type Results =
  | { state: "loading" }
  | { state: "ready"; places: VenuePlace[] }
  | { state: "rateLimited" | "unavailable" };

export function VenuePicker({
  initialQuery, selectedName, selectedAddress, onSelect,
}: {
  initialQuery: string;
  selectedName: string;
  selectedAddress: string;
  onSelect: (place: VenuePlace) => void;
}) {
  const { t } = useLocale();
  const searchId = useId();
  const [query, setQuery] = useState(initialQuery);
  const [search, setSearch] = useState({ query: initialQuery });
  const [results, setResults] = useState<Results>({ state: "loading" });
  const canSearch = query.trim().length >= 2 && results.state !== "loading";

  function findPlaces() {
    if (!canSearch) return;
    setResults({ state: "loading" });
    setSearch({ query: query.trim() });
  }

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ q: search.query });
    async function load() {
      try {
        const response = await fetch(`/api/venues?${params}`, { signal: controller.signal });
        if (!response.ok) {
          if (!controller.signal.aborted) {
            setResults({ state: response.status === 429 ? "rateLimited" : "unavailable" });
          }
          return;
        }
        const { places } = await response.json() as { places: VenuePlace[] };
        if (!controller.signal.aborted) setResults({ state: "ready", places });
      } catch {
        if (!controller.signal.aborted) setResults({ state: "unavailable" });
      }
    }
    void load();
    return () => controller.abort();
  }, [search]);

  const notice = results.state === "ready" ? (results.places.length ? null : "agentVenueEmpty")
    : results.state === "loading" ? "agentVenueLoading"
    : results.state === "rateLimited" ? "agentVenueRateLimited" : "agentVenueUnavailable";

  return (
    <section className="space-y-3 rounded-xl border border-ink/25 bg-white p-3" aria-labelledby={`${searchId}-heading`}>
      <h4 id={`${searchId}-heading`} className="font-bold">{t("agentVenueSearch")}</h4>
      <label className="sr-only" htmlFor={searchId}>{t("agentVenueQuery")}</label>
      <div className="flex flex-wrap gap-2">
        <input
          id={searchId}
          value={query}
          maxLength={VENUE_QUERY_LIMIT}
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              findPlaces();
            }
          }}
          className="field min-w-0 flex-1 basis-40"
        />
        <button type="button" onClick={findPlaces} disabled={!canSearch} className="chip bg-transparent disabled:opacity-50">
          {t("agentVenueFind")}
        </button>
      </div>
      {notice && <p role="status" className="text-sm">{t(notice)}</p>}
      {results.state === "ready" && results.places.length > 0 && (
        <ul className="divide-y divide-ink/15">
          {results.places.map(place => {
            const selected = selectedName === place.name && selectedAddress === place.address;
            return (
              <li key={place.id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelect(place)}
                  className={`w-full rounded-lg px-2 py-2.5 text-left ${selected ? "bg-mint" : "hover:bg-sky/25"}`}
                >
                  <span className="block break-words font-bold">{place.name}</span>
                  <span className="block break-words text-sm">{place.address}</span>
                  <span className="block text-sm font-semibold underline">
                    {t(selected ? "agentVenueSelected" : "agentVenueSelect")}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {results.state === "ready" && (
        <p className="text-xs">
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">
            {t("osmAttribution")}
          </a>
        </p>
      )}
    </section>
  );
}
