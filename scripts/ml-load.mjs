// Загружает TypeScript-код сайта в Node без сборки: транспиляция в CommonJS + алиас «@/».
import { createRequire } from "node:module";
import Module from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

let OUT = null;
function build() {
  if (OUT) return OUT;
  OUT = fs.mkdtempSync(path.join(os.tmpdir(), "lm-ml-"));
  const walk = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(path.join(ROOT, "src"), full);
      if (entry.isDirectory()) { walk(full); continue; }
      const dest = path.join(OUT, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      if (entry.name.endsWith(".json")) fs.copyFileSync(full, dest);
      else if (/\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts")) {
        const js = ts.transpileModule(fs.readFileSync(full, "utf8"), {
          compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, resolveJsonModule: true, jsx: ts.JsxEmit.ReactJSX },
          fileName: entry.name,
        }).outputText;
        fs.writeFileSync(dest.replace(/\.tsx?$/, ".js"), js);
      }
    }
  };
  walk(path.join(ROOT, "src", "lib"));
  const resolve = Module._resolveFilename;
  Module._resolveFilename = function (request, ...rest) {
    if (request.startsWith("@/")) request = path.join(OUT, request.slice(2));
    if (request === "server-only") return require.resolve("./ml-load.mjs");
    return resolve.call(this, request, ...rest);
  };
  return OUT;
}

export function load(rel) {
  return require(path.join(build(), rel));
}
