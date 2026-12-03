// Сравнение «было / стало»: старый разбор на правилах (запасной вариант в /api/ai/draft)
// против ML-агента — на фразах пилота (cases.json) и на ручном тесте (ml/data/requests_manual.jsonl).
// node scripts/ml-eval.mjs [--md отчёт.md]
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { load, ROOT } from "./ml-load.mjs";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const { mlDraft } = load("lib/ml/engine.js");
const norm = load("lib/ml/normalize.js");
const { stripKk } = load("lib/ml/features.js");

// ── Старый разбор: берём код функций из route.ts как есть и запускаем с подменённой датой ──
function baselineFor(fixedIso) {
  const src = fs.readFileSync(path.join(ROOT, "src/app/api/ai/draft/route.ts"), "utf8");
  const body = src.slice(src.indexOf("/** «Сейчас»"), src.indexOf("function str("));
  const js = ts.transpileModule(`${body}\nexports.fallbackDraft = fallbackDraft;`, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const RealDate = Date;
  class FixedDate extends RealDate { constructor(...a) { super(...(a.length ? a : [fixedIso])); } static now() { return new RealDate(fixedIso).getTime(); } }
  const format = load("lib/format.js");
  const i18n = load("lib/i18n/index.js");
  const agent = load("lib/event-agent.js");
  const ctx = { exports: {}, Date: FixedDate, Intl, Number, String, Math, ...format, ...i18n, ...agent, console };
  vm.runInNewContext(js, ctx);
  return ctx.exports.fallbackDraft;
}

const cases = JSON.parse(fs.readFileSync(path.join(ROOT, "cases.json"), "utf8")).cases;
const manual = fs.readFileSync(path.join(ROOT, "ml/data/requests_manual.jsonl"), "utf8").trim().split("\n").map(l => JSON.parse(l));
const pilotNow = { date: "2026-10-25", dow: 0, year: 2026 };
const pilotBaseline = baselineFor("2026-10-25T09:00:00+05:00");
const has = (value, stem) => stripKk(String(value ?? "").toLowerCase()).includes(stripKk(stem.toLowerCase()));

// Пилот: те же правила проверки, что в cases.json.
function pilotScore(draft, it) {
  return {
    type: draft.kind === it.type,
    title: has(draft.title, it.title_key),
    datetime: draft.starts_at === it.datetime,
    place: has(draft.location_name, it.place_stem),
    dress_code: (draft.dress_code ?? []).some(x => has(x, it.dress_stem)),
  };
}

// Ручной тест: эталон из разметки (поля, которые человек назвал во фразе).
function goldOf(row) {
  const spans = {};
  row.tags.forEach((tag, i) => {
    if (tag === "O") return;
    const slot = tag.slice(2);
    if (tag.startsWith("B-")) spans[slot] = [row.tokens[i]];
    else spans[slot]?.push(row.tokens[i]);
  });
  const text = s => (spans[s] ?? []).join(" ");
  return {
    kind: row.kind,
    title: text("TITLE"),
    date: spans.DATE ? norm.normalizeDate(text("DATE"), pilotNow) : null,
    time: spans.TIME ? norm.normalizeTime(text("TIME")) : null,
    place: spans.PLACE ? text("PLACE").split(" ").map(w => w.slice(0, 4)).join(" ") : null,
    dress: text("DRESS") || null,
  };
}
function manualScore(draft, gold) {
  const firstWord = s => s.split(" ")[0].slice(0, 5);
  const out = { type: draft.kind === gold.kind, title: has(draft.title, firstWord(gold.title)) };
  if (gold.date) out.date = draft.starts_at?.slice(0, 10) === gold.date || draft.date_hint === gold.date;
  if (gold.time) out.time = draft.starts_at?.slice(11, 16) === gold.time;
  if (gold.place) out.place = gold.place.split(" ").every(w => has(draft.location_name, w.replace(/[^\p{L}\d]/gu, "").slice(0, 4)));
  if (gold.dress) out.dress = (draft.dress_code ?? []).some(x => has(x, gold.dress.slice(0, 4)));
  return out;
}

function tally(rows) {
  const t = {};
  for (const r of rows) for (const [k, v] of Object.entries(r)) { t[k] ??= [0, 0]; t[k][0] += v ? 1 : 0; t[k][1] += 1; }
  return t;
}

const pilot = { ml: [], rules: [] };
for (const c of cases) {
  pilot.ml.push(pilotScore(mlDraft(c.prompt, "ru", pilotNow).draft, c.intended));
  pilot.rules.push(pilotScore(pilotBaseline(c.prompt, "ru", true), c.intended));
}
const man = { ml: [], rules: [] };
const t0 = performance.now();
for (const row of manual) {
  const gold = goldOf(row);
  man.ml.push(manualScore(mlDraft(row.text, "ru", pilotNow).draft, gold));
  man.rules.push(manualScore(pilotBaseline(row.text, "ru", true), gold));
}
const ms = (performance.now() - t0) / manual.length;

const fmt = ([ok, n]) => `${ok}/${n} (${Math.round(100 * ok / n)}%)`;
const lines = ["| Поле | Правила (было) | ML (стало) |", "|---|---|---|"];
const block = (title, data) => {
  const a = tally(data.rules), b = tally(data.ml);
  const all = (t) => Object.values(t).reduce((s, [ok, n]) => [s[0] + ok, s[1] + n], [0, 0]);
  return [`### ${title}`, "", ...lines, ...Object.keys(b).map(k => `| ${k} | ${fmt(a[k])} | ${fmt(b[k])} |`), `| **всего** | **${fmt(all(a))}** | **${fmt(all(b))}** |`, ""];
};
const md = [...block(`Пилот: ${cases.length} фраз из cases.json`, pilot), ...block(`Ручной тест: ${manual.length} фраз (RU и KK, в т.ч. без казахских букв)`, man), `Среднее время ML-разбора одной фразы: ${ms.toFixed(1)} мс.`].join("\n");
console.log(md);
const out = process.argv.indexOf("--md");
if (out > 0) fs.writeFileSync(process.argv[out + 1], md + "\n");
