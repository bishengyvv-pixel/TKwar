// 验收指标：文件规模、函数规模、入口行数、耦合计数、产物大小。
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (name.endsWith(".js")) out.push(full);
  }
  return out;
}

// 标记"代码字符"：字符串、注释里的花括号不参与配平。
function codeMask(text) {
  const mask = new Uint8Array(text.length);
  let i = 0;
  let state = 0; // 0 普通 1 单引号 2 双引号 3 反引号 4 行注释 5 块注释
  while (i < text.length) {
    const c = text[i];
    const n = text[i + 1];
    if (state === 0) {
      if (c === "/" && n === "/") { state = 4; i += 2; continue; }
      if (c === "/" && n === "*") { state = 5; i += 2; continue; }
      if (c === "'") { state = 1; i++; continue; }
      if (c === '"') { state = 2; i++; continue; }
      if (c === "`") { state = 3; i++; continue; }
      mask[i] = 1; i++; continue;
    }
    if (state === 1 || state === 2 || state === 3) {
      if (c === "\\") { i += 2; continue; }
      if ((state === 1 && c === "'") || (state === 2 && c === '"') || (state === 3 && c === "`")) state = 0;
      i++; continue;
    }
    if (state === 4) { if (c === "\n") state = 0; i++; continue; }
    if (c === "*" && n === "/") { state = 0; i += 2; continue; }
    i++;
  }
  return mask;
}

function lineAt(text, index) {
  let line = 1;
  for (let i = 0; i < index; i++) if (text[i] === "\n") line++;
  return line;
}

function blockEnd(text, mask, openBrace) {
  let depth = 0;
  for (let i = openBrace; i < text.length; i++) {
    if (!mask[i]) continue;
    if (text[i] === "{") depth++;
    else if (text[i] === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return text.length - 1;
}

const START = /^(?:export\s+)?(?:async\s+)?function\s+([A-Za-z0-9_$]+)\s*\(|^[ \t]{2,4}([A-Za-z0-9_$]+)\s*\([^)]*\)\s*\{/gm;

function functionSizes(text) {
  const mask = codeMask(text);
  const out = [];
  START.lastIndex = 0;
  let m;
  while ((m = START.exec(text))) {
    const name = m[1] || m[2];
    const nameStart = m.index + m[0].indexOf(name);
    if (!mask[nameStart]) continue;
    let brace = text.indexOf("{", m.index + m[0].length - 1);
    if (brace < 0 || !mask[brace]) {
      brace = text.indexOf("{", m.index);
    }
    if (brace < 0 || !mask[brace]) continue;
    const end = blockEnd(text, mask, brace);
    out.push({ name, lines: lineAt(text, end) - lineAt(text, m.index) + 1 });
  }
  return out;
}

const files = walk(join(ROOT, "src"));
const rows = files.map((f) => {
  const text = readFileSync(f, "utf8");
  return {
    path: relative(ROOT, f).replace(/\\/g, "/"),
    text,
    lines: text.split("\n").length,
    fns: functionSizes(text).map((x) => ({ ...x, path: relative(ROOT, f).replace(/\\/g, "/") }))
  };
});

const byFile = [...rows].sort((a, b) => b.lines - a.lines);
const byFn = rows.flatMap((r) => r.fns).sort((a, b) => b.lines - a.lines);

const main = rows.find((r) => r.path === "src/main.js");
let directGame = 0;
for (const r of rows) directGame += (r.text.match(/this\.game\./g) || []).length;

let bundle = 0;
try {
  bundle = statSync(join(ROOT, "dist/game.js")).size;
} catch (e) {
  bundle = 0;
}

const tests = readdirSync(join(ROOT, "tests")).filter((n) => n.endsWith(".test.js"));

console.log("== 文件规模（前 10）==");
for (const r of byFile.slice(0, 10)) console.log(String(r.lines).padStart(5), r.path);
console.log(`文件总数: ${rows.length}；最大: ${byFile[0].lines} 行；全部 ≤220: ${byFile.every((r) => r.lines <= 220) ? "是" : "否"}`);

console.log("\n== 函数规模（前 8）==");
for (const f of byFn.slice(0, 8)) console.log(String(f.lines).padStart(5), `${f.path} :: ${f.name}`);
console.log(`最大函数: ${byFn[0].lines} 行；全部 ≤60: ${byFn.every((f) => f.lines <= 60) ? "是" : "否"}`);

console.log("\n== 入口与耦合 ==");
console.log(`src/main.js: ${main.lines} 行`);
console.log(`this.game.* 直取: ${directGame} 处`);
console.log(`测试文件: ${tests.length} 个`);
console.log(`dist/game.js: ${bundle} B`);
