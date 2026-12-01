// Тесты правил QazLingua: node --test scripts/qazlingua.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadModules } from "./qazlingua.mjs";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const load = loadModules(["src/lib/qazlingua/glossary.ts", "src/lib/qazlingua/rules.ts", "src/lib/qazlingua/source-scan.ts"]);
const { checkCatalogs, checkText, kazakhVariants, hasStem, summarize } = load("src/lib/qazlingua/rules.ts");
const { scanSource } = load("src/lib/qazlingua/source-scan.ts");
const { GLOSSARY } = load("src/lib/qazlingua/glossary.ts");

const rules = issues => issues.map(i => i.rule).sort();
const check = (ru, kk, en = ru, config = {}) => checkCatalogs({ catalogs: { ru, kk, en }, config });

test("QL001 и QL002: недостающий и лишний ключ", () => {
  const issues = check({ a: "Встреча", b: "Гости" }, { a: "Кездесу", c: "Артық" }, { a: "Event", b: "Guests" });
  assert.ok(issues.some(i => i.rule === "QL001" && i.key === "b" && i.locale === "kk"));
  assert.ok(issues.some(i => i.rule === "QL002" && i.key === "c"));
});

test("QL004: переменные должны совпадать, кроме разрешённых", () => {
  const bad = check({ a: "Придут: {count}" }, { a: "Келетіндер: {cnt}" }, { a: "Going: {count}" });
  assert.equal(bad.filter(i => i.rule === "QL004").length, 1);
  const ok = check({ a: "через {days} {word}" }, { a: "{days} күннен кейін" }, { a: "in {days} {word}" }, { optionalPlaceholders: { a: ["word"] } });
  assert.equal(ok.filter(i => i.rule === "QL004").length, 0);
});

test("QL005: копия русской строки, но не заимствование", () => {
  assert.ok(rules(check({ a: "Не получилось" }, { a: "Не получилось" }, { a: "Failed" })).includes("QL005"));
  assert.ok(!rules(check({ a: "Коворкинг" }, { a: "Коворкинг" }, { a: "Coworking" })).includes("QL005"));
});

test("QL006: русские служебные слова, но не казахские омографы и инициалы", () => {
  assert.ok(rules(checkText("Төлем для кездесу", "kk", {})).includes("QL006"));
  assert.ok(!rules(checkText("Кім не әкеледі?", "kk", {})).includes("QL006"), "«не» по-казахски — «что»");
  assert.ok(!rules(checkText("Мысалы, Данияр С.", "kk", {})).includes("QL006"));
});

test("QL008: латиница внутри кириллического слова и подсказка дефиса", () => {
  const [issue] = checkText("Kaspiде төле", "kk", {}).filter(i => i.rule === "QL008");
  assert.equal(issue.fix, "Kaspi-де");
  assert.ok(rules(checkText("Kaspi-де төле", "kk", {})).every(r => r !== "QL008"));
  // Латинская i вместо казахской і.
  assert.ok(rules(checkText("Бiрiншi", "kk", {})).includes("QL008"));
});

test("QL009: русское сокращение дня недели исправляется автоматически", () => {
  const [issue] = checkText("Сб, 24 қазан · 19:00", "kk", {}).filter(i => i.rule === "QL009");
  assert.equal(issue.fix, "Сн, 24 қазан · 19:00");
});

test("QL010 и QL014: кавычки и типографика", () => {
  assert.ok(rules(checkText('Бас "Жариялау" түймесін', "kk", {})).includes("QL010"));
  assert.ok(rules(checkText("Күте тұр...", "kk", {})).includes("QL014"));
  assert.ok(rules(checkText("Бір  минут", "kk", {})).includes("QL014"));
});

test("QL017: обращение на «вы» при тоне сайта на «ты»", () => {
  assert.ok(rules(checkText("Сіз келесіз бе?", "kk", {})).includes("QL017"));
  assert.ok(!rules(checkText("чтобы мы знали, сколько вас будет", "ru", {})).includes("QL017"), "«вас» — множественное");
  assert.ok(!rules(checkText("Келесің бе?", "kk", {})).includes("QL017"));
});

test("QL011: двоеточие на стыке строк", () => {
  assert.ok(rules(check({ a: "Не получилось отправить:" }, { a: "Хат жіберілмеді." }, { a: "Couldn't send:" })).includes("QL011"));
});

test("QL012 и QL013: глоссарий, включая чередование п/б, қ/ғ", () => {
  assert.deepEqual(kazakhVariants("жауап"), ["жауап", "жауаб"]);
  assert.ok(hasStem("Жауабыңды жаңарт", ["жауап"], true));
  assert.ok(hasStem("Қонағың келді", ["қонақ"], true));
  const forbidden = check({ a: "Предложу дресс-код" }, { a: "Киім үлгісін ұсынамын" }, { a: "Dress code" });
  assert.ok(rules(forbidden).includes("QL012"));
  const wrong = check({ a: "Ссылка для гостей" }, { a: "Адамдарға арналған сілтеме" }, { a: "Guest link" });
  assert.ok(wrong.some(i => i.rule === "QL013" && i.termId === "guest"));
});

test("QL016: одна русская строка — один перевод", () => {
  const issues = check({ a: "Войти", b: "Войти" }, { a: "Кіру", b: "Кір" }, { a: "Sign in", b: "Sign in" });
  assert.equal(issues.filter(i => i.rule === "QL016").length, 2);
});

test("QL015: текст в JSX и атрибутах ловится, t() и бренды — нет", () => {
  const code = `export const A = ({ t }) => (<div aria-label="Меню">
    <p>{n} придут</p>
    <p>{t("countYes")}</p>
    <b>Let's meet!</b>
    {/* комментарий */}
  </div>);`;
  const issues = scanSource(ts, "A.tsx", code, { allowStrings: ["Let's meet!"] });
  assert.deepEqual(issues.map(i => i.text).sort(), ["Меню", "придут"]);
});

test("QL015: локализованные данные ru/kk/en в коде проверяются правилами текста", () => {
  const code = `const ideas = { kk: { venue: "Kaspiде төле" }, ru: { venue: "Оплата" } };`;
  const issues = scanSource(ts, "data.ts", code);
  assert.deepEqual(rules(issues), ["QL008"]);
});

test("qazlingua-ignore отключает строку с причиной", () => {
  const code = `// qazlingua-ignore: имена в демо\nconst name = "Айдана";`;
  assert.equal(scanSource(ts, "demo.ts", code).length, 0);
});

test("summarize считает покрытие и долю ключей без замечаний", () => {
  const cats = { ru: { a: "Гости", b: "Встреча" }, kk: { a: "Қонақтар", b: "" }, en: { a: "Guests", b: "Event" } };
  const kk = summarize(checkCatalogs({ catalogs: cats }), cats).find(s => s.locale === "kk");
  assert.equal(kk.coverage, 50);
  assert.equal(kk.quality, 50);
});

test("глоссарий: 150+ терминов, уникальные id, enforce-термины с основами", () => {
  assert.ok(GLOSSARY.length >= 150, `терминов: ${GLOSSARY.length}`);
  assert.equal(new Set(GLOSSARY.map(t => t.id)).size, GLOSSARY.length);
  for (const t of GLOSSARY.filter(t => t.enforce)) assert.ok(t.ruStems?.length && t.kkStems?.length, t.id);
});

test("казахские даты и числа совпадают с CLDR и не зависят от Intl браузера", () => {
  const fmt = loadModules(["src/lib/i18n/kk-calendar.ts", "src/lib/i18n/ru.ts", "src/lib/i18n/kk.ts", "src/lib/i18n/en.ts", "src/lib/i18n/index.ts", "src/lib/format.ts"], { "@/lib/i18n/kk-calendar": "src/lib/i18n/kk-calendar.ts", "./i18n": "src/lib/i18n/index.ts" })("src/lib/format.ts");
  for (let m = 0; m < 12; m++) {
    for (const day of [1, 9, 15, 28]) {
      const iso = new Date(Date.UTC(2026, m, day, 9, 5)).toISOString();
      const cldr = new Intl.DateTimeFormat("kk-KZ", { timeZone: "Asia/Almaty", weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
      assert.equal(fmt.formatDate(iso, "kk"), cldr, iso);
      const short = new Intl.DateTimeFormat("kk-KZ", { timeZone: "Asia/Almaty", month: "short" }).format(new Date(iso)).replace(".", "");
      assert.equal(fmt.formatDayMonth(iso, "kk").month, short);
      assert.equal(fmt.formatTime(iso, "kk"), "14:05");
    }
  }
  for (const n of [0, 500, 60000, 1234567]) assert.equal(fmt.formatMoney(n, "kk"), `${new Intl.NumberFormat("kk-KZ").format(n)} ₸`);
  // В браузере без данных kk Intl дал бы «M12 3» и «60,000» — проверяем, что их нет.
  assert.doesNotMatch(fmt.formatDate("2026-12-03T14:00:00Z", "kk"), /M\d/);
  assert.equal(fmt.formatMoney(60000, "kk"), "60 000 ₸");
});
