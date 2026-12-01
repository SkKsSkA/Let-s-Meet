#!/usr/bin/env node
/**
 * QazLingua CLI — проверка качества переводов Let's meet!.
 *
 *   node scripts/qazlingua.mjs                  проверить, код выхода 1 при ошибках
 *   node scripts/qazlingua.mjs --json out.json  сохранить отчёт в JSON
 *   node scripts/qazlingua.mjs --md out.md      сохранить отчёт в Markdown (для PR и защиты)
 *   node scripts/qazlingua.mjs --snapshot       обновить src/lib/qazlingua/snapshot.json для панели владельца
 *   node scripts/qazlingua.mjs apply patch.json применить одобренные правки из панели к kk.ts
 *
 * Новых зависимостей нет: TypeScript-модули проекта транспилируются тем же компилятором, что и `npm run typecheck`.
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const config = JSON.parse(fs.readFileSync(path.join(ROOT, "qazlingua.config.json"), "utf8"));

/** Транспилирует .ts-модули во временную папку и подключает их как CommonJS. */
export function loadModules(files, aliases = {}) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "qazlingua-"));
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    let js = ts.transpileModule(src, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
      fileName: rel,
    }).outputText;
    for (const [from, to] of Object.entries(aliases)) {
      const target = path.relative(path.dirname(path.join(out, rel)), path.join(out, to.replace(/\.tsx?$/, ".js")));
      js = js.split(`require("${from}")`).join(`require("${target.startsWith(".") ? target : `./${target}`}")`);
    }
    const dest = path.join(out, rel.replace(/\.tsx?$/, ".js"));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, js);
  }
  return rel => require(path.join(out, rel.replace(/\.tsx?$/, ".js")));
}

const load = loadModules([
  "src/lib/qazlingua/glossary.ts",
  "src/lib/qazlingua/rules.ts",
  "src/lib/qazlingua/source-scan.ts",
  ...Object.values(config.catalogs),
]);
const { checkCatalogs, summarize, codeSummary, RULES } = load("src/lib/qazlingua/rules.ts");
const { scanSource } = load("src/lib/qazlingua/source-scan.ts");
const { GLOSSARY } = load("src/lib/qazlingua/glossary.ts");

function catalogs() {
  return Object.fromEntries(Object.entries(config.catalogs).map(([locale, file]) => [locale, load(file).default]));
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return /\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".d.ts") ? [full] : [];
  });
}

export function run() {
  const cats = catalogs();
  const issues = checkCatalogs({ catalogs: cats, config });
  const ignored = Object.keys(config.ignoreFiles ?? {});
  const files = config.scan.flatMap(dir => walk(path.join(ROOT, dir)))
    .map(f => path.relative(ROOT, f).split(path.sep).join("/"))
    .filter(f => !ignored.some(prefix => f.startsWith(prefix)))
    .sort();
  for (const file of files) issues.push(...scanSource(ts, file, fs.readFileSync(path.join(ROOT, file), "utf8"), config));
  return { issues, summary: summarize(issues, cats), code: codeSummary(issues), files: files.length, glossary: GLOSSARY.length };
}

function toMarkdown({ issues, summary, code, files, glossary }) {
  const rows = summary.map(s => `| ${s.locale.toUpperCase()} | ${s.coverage}% | ${s.quality}% | ${s.errors} | ${s.warnings} | ${s.info} |`);
  const byRule = Object.entries(RULES).map(([id, r]) => [id, r, issues.filter(i => i.rule === id).length]).filter(([, , c]) => c);
  const list = issues.filter(i => i.severity !== "info").map(i =>
    `| ${i.severity} | ${i.rule} | ${i.locale} | ${i.key ?? `${i.file}:${i.line}`} | ${(i.text ?? "").replace(/\|/g, "\\|").slice(0, 80)} | ${(i.detail ?? "").replace(/\|/g, "\\|")} |`);
  return [
    "# QazLingua — отчёт о качестве локализации",
    "",
    `Ключей: ${summary[0].keys} · файлов кода: ${files} · терминов в глоссарии: ${glossary}`,
    "",
    "| Язык | Покрытие | Ключи без замечаний | Ошибки | Предупреждения | Инфо |",
    "|---|---|---|---|---|---|",
    ...rows,
    "",
    `Код: текстов интерфейса мимо t() — ${code.hardcoded}, ошибок ${code.errors}, предупреждений ${code.warnings} (в ${code.files} файлах).`,
    "",
    "## По правилам",
    "",
    "| Правило | Что проверяет | Найдено |",
    "|---|---|---|",
    ...byRule.map(([id, r, c]) => `| ${id} | ${r.title.ru} | ${c} |`),
    "",
    "## Замечания",
    "",
    "| Уровень | Правило | Язык | Где | Текст | Подробно |",
    "|---|---|---|---|---|---|",
    ...list,
    "",
  ].join("\n");
}

function printReport(result) {
  const { issues, summary, code } = result;
  const color = (c, s) => (process.stdout.isTTY ? `\x1b[${c}m${s}\x1b[0m` : s);
  for (const i of issues.filter(x => x.severity !== "info")) {
    const where = i.key ? `${i.locale}.${i.key}` : `${i.file}:${i.line}`;
    const tag = i.severity === "error" ? color(31, "error  ") : color(33, "warning");
    console.log(`${tag} ${i.rule} ${where}  ${RULES[i.rule].title.ru}${i.detail ? ` — ${i.detail}` : ""}`);
    if (i.text) console.log(`        ${color(2, JSON.stringify(i.text).slice(0, 140))}`);
  }
  console.log("\nQazLingua");
  for (const s of summary) {
    console.log(`  ${s.locale.toUpperCase()}  покрытие ${s.coverage}%  без замечаний ${s.quality}%  ошибки ${s.errors}  предупреждения ${s.warnings}`);
  }
  console.log(`  КОД мимо t(): ${code.hardcoded}  ошибки ${code.errors}  предупреждения ${code.warnings}  файлов с замечаниями ${code.files}`);
}

/** Применяет одобренные правки: [{ "locale": "kk", "key": "…", "after": "…" }]. */
function apply(patchFile) {
  const patch = JSON.parse(fs.readFileSync(patchFile, "utf8"));
  const byLocale = new Map();
  for (const p of patch) byLocale.set(p.locale, [...(byLocale.get(p.locale) ?? []), p]);
  for (const [locale, items] of byLocale) {
    const rel = config.catalogs[locale];
    if (!rel) throw new Error(`Неизвестный язык: ${locale}`);
    const file = path.join(ROOT, rel);
    let code = fs.readFileSync(file, "utf8");
    const sf = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
    const edits = [];
    ts.forEachChild(sf, function visit(node) {
      if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name)) {
        const item = items.find(p => p.key === node.name.text);
        if (item && ts.isStringLiteralLike(node.initializer)) edits.push([node.initializer.getStart(sf), node.initializer.end, JSON.stringify(item.after), item.key]);
      }
      ts.forEachChild(node, visit);
    });
    for (const [start, end, value] of edits.sort((a, b) => b[0] - a[0])) code = code.slice(0, start) + value + code.slice(end);
    fs.writeFileSync(file, code);
    const done = new Set(edits.map(e => e[3]));
    console.log(`${rel}: применено ${done.size} из ${items.length}`);
    for (const p of items) if (!done.has(p.key)) console.log(`  ключ не найден: ${p.key}`);
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const args = process.argv.slice(2);
  if (args[0] === "apply") {
    apply(path.resolve(args[1]));
  } else {
    const result = run();
    const flag = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
    if (flag("--json")) fs.writeFileSync(flag("--json"), JSON.stringify(result, null, 2));
    if (flag("--md")) fs.writeFileSync(flag("--md"), toMarkdown(result));
    if (args.includes("--snapshot")) {
      const snapshot = {
        generatedAt: new Date().toISOString(),
        files: result.files,
        source: result.issues.filter(i => i.file),
      };
      fs.writeFileSync(path.join(ROOT, "src/lib/qazlingua/snapshot.json"), `${JSON.stringify(snapshot, null, 2)}\n`);
    }
    if (!args.includes("--quiet")) printReport(result);
    const errors = result.issues.filter(i => i.severity === "error").length;
    process.exitCode = errors && !args.includes("--no-fail") ? 1 : 0;
  }
}
