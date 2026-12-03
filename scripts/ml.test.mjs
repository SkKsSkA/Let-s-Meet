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
