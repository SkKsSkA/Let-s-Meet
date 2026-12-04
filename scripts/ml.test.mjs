// Тесты ML-агента: node --test scripts/ml.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { load, ROOT } from "./ml-load.mjs";

const nlu = load("lib/ml/nlu.js");
const norm = load("lib/ml/normalize.js");
const { mlDraft } = load("lib/ml/engine.js");
const { plan } = load("lib/ml/planner.js");

test("TypeScript на сайте даёт те же предсказания, что Python при обучении", () => {
  const rows = JSON.parse(fs.readFileSync(path.join(ROOT, "ml/reports/python_predictions.json"), "utf8"));
  let tags = 0, same = 0;
  for (const r of rows) {
    assert.equal(nlu.detectLanguage(r.input).lang, r.lang, r.input);
    const u = nlu.understand(r.input);
    assert.equal(u.text, r.text, "восстановление букв: " + r.input);
    assert.equal(u.kind.value, r.kind, r.input);
    tags += r.tags.length;
    same += r.tags.filter((t, i) => t === u.tags[i]).length;
  }
  assert.ok(rows.length >= 500);
  assert.equal(same, tags, `совпало меток ${same} из ${tags}`);
});

const now = { date: "2026-10-25", dow: 0, year: 2026 }; // воскресенье, как в пилоте

test("даты: дни недели, «завтра», число и месяц — на русском и казахском", () => {
  assert.equal(norm.normalizeDate("пятницу", now), "2026-10-30");
  assert.equal(norm.normalizeDate("сенбіде", now), "2026-10-31");
  assert.equal(norm.normalizeDate("сенбиде", now), "2026-10-31");
  assert.equal(norm.normalizeDate("дүйсенбі күні", now), "2026-10-26");
  assert.equal(norm.normalizeDate("жексенбіде", now), "2026-11-01");
  assert.equal(norm.normalizeDate("завтра", now), "2026-10-26");
  assert.equal(norm.normalizeDate("бүрсігүні", now), "2026-10-27");
  assert.equal(norm.normalizeDate("28 октября", now), "2026-10-28");
  assert.equal(norm.normalizeDate("5 желтоқсанда", now), "2026-12-05");
  assert.equal(norm.normalizeDate("15 января", now), "2027-01-15");
  assert.equal(norm.normalizeDate("следующую пятницу", now), "2026-11-06");
  assert.equal(norm.normalizeDate("31 февраля", now), null);
});

test("время: 19:00, «7 вечера», «кешкі 7-де», «таңғы 9-да»", () => {
  assert.equal(norm.normalizeTime("19:00"), "19:00");
  assert.equal(norm.normalizeTime("7:30"), "07:30");
  assert.equal(norm.normalizeTime("7 вечера"), "19:00");
  assert.equal(norm.normalizeTime("кешкі 7-де"), "19:00");
  assert.equal(norm.normalizeTime("таңғы 9-да"), "09:00");
  assert.equal(norm.normalizeTime("сағат 18-де"), "18:00");
  assert.equal(norm.normalizeTime("полдень"), "12:00");
  assert.equal(norm.normalizeTime("20.30"), "20:30");
  assert.equal(norm.normalizeTime("түстен кейін 3-те"), "15:00");
});

test("планировщик не меняет то, что человек указал сам", () => {
  const p = plan({ kind: "День рождения", now, guests: 15, budget: 6000, date: "2026-10-31", hour: 19, venue: "cafe" });
  assert.equal(p.best.date, "2026-10-31");
  assert.equal(p.best.hour, 19);
  assert.equal(p.best.venue, "cafe");
  assert.equal(p.alternatives.length, 0);
});

test("планировщик выбирает лучший вариант и даёт альтернативы", () => {
  const p = plan({ kind: "Пробежка", now, guests: null, budget: 1000, date: null, hour: null, venue: null });
  assert.ok(["park", "nature"].includes(p.best.venue), p.best.venue);
  assert.ok(p.best.rate >= Math.max(...p.alternatives.map(a => a.rate)));
  assert.ok(p.alternatives.length >= 2);
});

test("полный путь: фраза → черновик встречи без Gemini", () => {
  const { draft, insight } = mlDraft("Айгеримнин туган куни сенбиде кешки 7-де Sweet кафесинде, 15 адам, дресс-код ак", "kk", now);
  assert.equal(draft.kind, "День рождения");
  assert.equal(draft.starts_at, "2026-10-31T19:00");
  assert.match(draft.title, /Айгерімнің туған күні/);
  assert.match(draft.location_name, /Sweet/);
  assert.equal(insight.plan.guests, 15);
  assert.ok(insight.restoredText);
});

test("новые форматы: из фразы, выученные по встречам пользователей, готовые не ломаются", () => {
  // Нет в списке из 7 — формат берётся из фразы, профиль — от ближайшего (спорт → как пробежка)
  const v = mlDraft("Волейбол в субботу в 11:00, 12 человек", "ru", now);
  assert.equal(v.draft.kind, "Волейбол");
  assert.equal(v.insight.kind.source, "phrase");
  assert.equal(v.insight.kind.preset, "Пробежка");
  assert.equal(mlDraft("сенбіде волейбол ойнаймыз, 10 адам", "kk", now).draft.kind, "Волейбол");
  assert.equal(mlDraft("идём в кино в субботу", "ru", now).draft.kind, "Кино");
  // Заимствованные слова не «чиним» казахскими буквами, падежи снимаем, имена не берём в формат
  const c = mlDraft("концерт", "ru", now);
  assert.equal(c.draft.kind, "Концерт");
  assert.equal(c.insight.restoredText, null);
  assert.equal(c.draft.bring.length, 0); // для концерта не нужны «пледы» или «торт»
  assert.equal(mlDraft("сенбіде концертке барамыз", "kk", now).draft.kind, "Концерт");
  assert.equal(mlDraft("концерт Скриптонита в субботу", "ru", now).draft.kind, "Концерт");
  assert.equal(mlDraft("футбол", "ru", now).draft.kind, "Футбол");
  assert.match(mlDraft("ертен кинога барамыз кешки 7-де", "kk", now).insight.restoredText ?? "", /киноға/);
  // Занятия, которых не было в обучении
  assert.equal(mlDraft("лазертаг с коллегами завтра", "ru", now).draft.kind, "Лазертаг");
  assert.equal(mlDraft("турнир по волейболу 14 декабря", "ru", now).draft.kind, "Турнир по волейболу");
  // Выученный формат (вписывали организаторы) побеждает, пока модель не уверена на 90%+
  const learned = [{ kind: "Пляжный волейбол", count: 2 }, { kind: "Квиз", count: 5 }];
  const b = mlDraft("пляжный волейбол на Капчагае в воскресенье", "ru", now, { learnedKinds: learned });
  assert.equal(b.draft.kind, "Пляжный волейбол");
  assert.equal(b.insight.kind.source, "learned");
  assert.equal(mlDraft("квиз в баре в пятницу в 20:00", "ru", now, { learnedKinds: learned }).draft.kind, "Квиз");
  // Уверенные готовые форматы не трогаем, даже если есть выученные
  assert.equal(mlDraft("у Камилы днюха завтра в 19:00", "ru", now, { learnedKinds: learned }).draft.kind, "День рождения");
  assert.equal(mlDraft("Тусовка у Ерлана в субботу", "ru", now, { learnedKinds: learned }).insight.kind.source, "model");
});

test("площадка подбирается под само занятие", () => {
  const { mlDraft } = load("lib/ml/engine.js");
  const { venueTypeQuery } = load("lib/places.js");
  const now = { date: "2026-10-25", dow: 0, year: 2026 };
  // Боулинг — боулинги, а не «антикафе» от похожих «Настольных игр»
  const b = mlDraft("пойдем в боулинг в субботу", "ru", now);
  assert.equal(b.draft.venueSearch, "боулинг, Алматы");
  assert.equal(b.insight.venueLabel, "venueTypeBowling");
  assert.equal(mlDraft("сенбіде боулингке барамыз", "kk", now).draft.venueSearch, "боулинг, Алматы");
  assert.equal(mlDraft("концерт в пятницу", "ru", now).draft.venueSearch, "концертный зал, Алматы");
  assert.equal(mlDraft("футбол в воскресенье", "ru", now).draft.venueSearch, "стадион, Алматы");
  assert.equal(mlDraft("сходим в театр в субботу", "ru", now).draft.venueSearch, "театр, Алматы");
  // Своё место из фразы важнее; антикафе в OpenStreetMap нет — ищем кафе
  assert.equal(mlDraft("квиз в баре в пятницу", "ru", now).insight.venueLabel, null);
  assert.doesNotMatch(mlDraft("настолки в пятницу", "ru", now).draft.venueSearch, /антикафе/);
  // Типы мест, которые Nominatim ищет по типу; «в баре», «в театре» — тоже
  assert.equal(venueTypeQuery("баре, Алматы"), "bar in Алматы");
  assert.equal(venueTypeQuery("театр, Алматы"), "theatre in Алматы");
  assert.equal(venueTypeQuery("стадион, Астана"), "stadium in Астана");
  assert.equal(venueTypeQuery("боулинг, Алматы"), null); // по названию
});

test("поездки, аэропорт и горы — само место, а не бар", () => {
  const { mlDraft } = load("lib/ml/engine.js");
  const { findDestination } = load("lib/ml/destinations.js");
  const now = { date: "2026-10-25", dow: 0, year: 2026 };
  // За рубеж: формат «Путешествие», поиск самого места без «, Алматы»
  const t = mlDraft("отдых в Турции", "ru", now);
  assert.equal(t.draft.kind, "Путешествие");
  assert.equal(t.draft.venueSearch, "Турция");
  assert.equal(mlDraft("США", "ru", now).draft.venueSearch, "США");
  assert.equal(mlDraft("АҚШ-қа ұшамыз", "kk", now).draft.kind, "Путешествие");
  // Аэропорт и горы
  const a = mlDraft("встречаем Айгерим в аэропорту в 18:00", "ru", now);
  assert.equal(a.draft.kind, "Встреча в аэропорту");
  assert.equal(a.draft.venueSearch, "аэропорт, Алматы");
  assert.equal(mlDraft("едем в горы в субботу", "ru", now).draft.venueSearch, "ущелье, Алматы");
  assert.equal(mlDraft("сенбіде тауға барамыз", "kk", now).draft.kind, "Выезд на природу");
  assert.equal(mlDraft("Шымбулак в воскресенье", "ru", now).draft.venueSearch, "Шымбулак");
  // Кухня страны — не поездка; заведение в названии формата — ищем его
  assert.equal(findDestination("китайский ресторан"), null);
  assert.equal(findDestination("европейская кухня"), null);
  assert.equal(mlDraft("китайский ресторан в пятницу", "ru", now).draft.venueSearch, "ресторан, Алматы");
});
