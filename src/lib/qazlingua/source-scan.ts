/**
 * QazLingua · поиск текста интерфейса, который обходит t().
 * Работает в CLI: получает модуль typescript и содержимое файла, ничего не читает с диска сам.
 */
import type * as TS from "typescript";
import { checkText, RULES, type CatalogLocale, type Issue } from "./rules";

export interface ScanConfig {
  /** Строки, которые не переводятся: бренды, коды. */
  allowStrings?: string[];
}

const CYR = /\p{Script=Cyrillic}/u;
const LETTERS = /\p{L}{2,}/u;
/** Атрибуты, которые видит или слышит пользователь. */
const UI_ATTRS = new Set(["aria-label", "alt", "title", "placeholder", "label"]);
const LOCALE_PROPS = new Set<string>(["ru", "kk", "en"]);
const IGNORE = "qazlingua-ignore";

export function scanSource(ts: typeof TS, fileName: string, code: string, config: ScanConfig = {}): Issue[] {
  const sf = ts.createSourceFile(fileName, code, ts.ScriptTarget.Latest, true, fileName.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  if (code.includes(`${IGNORE}-file`)) return [];
  const lines = code.split("\n");
  const allow = new Set((config.allowStrings ?? []).map(s => s.trim()));
  const issues: Issue[] = [];

  const lineOf = (node: TS.Node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
  const ignored = (line: number) => /qazlingua-ignore(?!-file)/.test(lines[line - 2] ?? "") || /qazlingua-ignore(?!-file)/.test(lines[line - 1] ?? "");

  /** Ближайший объектный ключ ru / kk / en выше по дереву — значит, это локализованные данные. */
  function localeOf(node: TS.Node): CatalogLocale | null {
    for (let p: TS.Node | undefined = node.parent; p; p = p.parent) {
      if (ts.isPropertyAssignment(p) && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) && LOCALE_PROPS.has(p.name.text)) {
        return p.name.text as CatalogLocale;
      }
    }
    return null;
  }

  function insideIgnoredCall(node: TS.Node) {
    for (let p: TS.Node | undefined = node.parent; p; p = p.parent) {
      if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p)) return true;
      if (ts.isCallExpression(p)) {
        const callee = p.expression.getText(sf);
        if (/^(console\.\w+|require|new URL|fetch)$/.test(callee)) return true;
      }
      if (ts.isPropertyAssignment(p) && p.name === node) return true;
    }
    return false;
  }

  function report(node: TS.Node, raw: string, severity: Issue["severity"], detail: string) {
    const text = raw.replace(/\s+/g, " ").trim();
    if (!text || allow.has(text)) return;
    // Адреса, почта и копирайт не переводятся.
    if (/^(https?:\/\/\S+|[\w.+-]+@[\w.-]+|©.*)$/u.test(text)) return;
    const line = lineOf(node);
    if (ignored(line)) return;
    issues.push({ rule: "QL015", severity, locale: CYR.test(text) ? "ru" : "en", file: fileName, line, text, detail });
  }

  function visit(node: TS.Node) {
    if (ts.isJsxText(node)) {
      if (LETTERS.test(node.text)) report(node, node.text, "error", "текст в JSX");
    } else if (ts.isJsxAttribute(node)) {
      const name = node.name.getText(sf);
      const init = node.initializer;
      if (UI_ATTRS.has(name) && init && ts.isStringLiteral(init) && LETTERS.test(init.text)) {
        report(init, init.text, "error", `атрибут ${name}`);
      }
    } else if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) && CYR.test(node.text)) {
      if (ts.isJsxAttribute(node.parent)) return;
      const locale = localeOf(node);
      if (locale) {
        // Локализованные данные вне каталогов (подсказки агента и т. п.): проверяем теми же правилами.
        const line = lineOf(node);
        if (!ignored(line)) issues.push(...checkText(node.text, locale, { file: fileName, line }).filter(i => i.rule !== "QL007"));
      } else if (!insideIgnoredCall(node)) {
        report(node, node.text, RULES.QL015.severity === "error" && fileName.endsWith(".tsx") ? "error" : "warning", "строка с кириллицей");
      }
    } else if (ts.isJsxExpression(node) && node.expression && ts.isStringLiteral(node.expression) && LETTERS.test(node.expression.text) && node.expression.text.trim().length > 1) {
      report(node.expression, node.expression.text, "error", "строка в JSX");
      return;
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  return issues;
}
