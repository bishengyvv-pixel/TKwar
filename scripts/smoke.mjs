// 冒烟测试：无头 Chrome + CDP，固定随机种子与脚本化输入，推进固定帧数后比对快照。
//
//   node scripts/smoke.mjs             构建 → 跑一遍 → 与 tests/smoke/expected.json 比对
//   node scripts/smoke.mjs --update    构建 → 跑一遍 → 用本次结果覆盖基线
//   node scripts/smoke.mjs --no-build  跳过构建，直接测现有 dist
//   node scripts/smoke.mjs --dump      只打印本次快照，不比对
//
// 退出码：0 通过 / 1 不一致或启动失败。基线由重构前的实现生成，是行为等价的验收标准。
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist", "index.html");
const BASELINE = join(ROOT, "tests", "smoke", "expected.json");
const PROFILE = join(ROOT, ".tmp-smoke-profile-" + process.pid + "-" + Date.now());

// 清掉以前异常退出留下的 profile；Windows 上常被残留 Chrome 占住，失败就跳过
function cleanOldProfiles() {
  let names = [];
  try {
    names = readdirSync(ROOT);
  } catch (e) {
    return;
  }
  for (const name of names) {
    if (!name.startsWith(".tmp-smoke-profile")) continue;
    try {
      rmSync(join(ROOT, name), { recursive: true, force: true });
    } catch (e) {
      /* 被占用，留到下次 */
    }
  }
}
const SEED = 20261204;
const PORT = 9400 + Math.floor(Math.random() * 90);
const args = new Set(process.argv.slice(2));

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser"
].filter(Boolean);

// 页面加载前替换 Math.random，让特效抖动、敌人环绕方向等也完全可复现
const DETERMINISTIC_RANDOM = `(() => {
  let a = 0x5eed1234;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();`;

// 固定剧本：INTRO → 自然刷怪 → 定点靶（正前方 20 单位）→ 主炮击杀 → 前进 → 连射 → 机枪 → 收尾
const SCENARIO = `(() => {
  window.requestAnimationFrame = () => 0;
  const g = window.__game.game;
  g.startGame();
  let t = g.last;
  const step = (n) => { for (let i = 0; i < n; i++) { t += 16.7; g.frame(t); } };
  const snap = () => JSON.parse(JSON.stringify(g.state_()));
  const out = {};
  step(150); out.intro = snap();
  step(60); out.spawned = snap();
  g.debugSpawn("drone", 20, 0);
  step(3);
  g.input.mouse.left = true; step(3); g.input.mouse.left = false;
  step(45); out.killed = snap();
  g.input.keys.add("KeyW"); step(40); g.input.keys.delete("KeyW"); step(20);
  out.moved = snap();
  for (let i = 0; i < 2; i++) { g.input.mouse.left = true; step(3); g.input.mouse.left = false; step(90); }
  out.fired = snap();
  g.input.mouse.right = true; step(30); g.input.mouse.right = false;
  step(120); out.final = snap();
  const info = g.renderer.info;
  out.render = {
    calls: info.render.calls,
    triangles: info.render.triangles,
    geometries: info.memory.geometries,
    textures: info.memory.textures
  };
  return JSON.stringify(out);
})()`;

function findChrome() {
  for (const p of CHROME_CANDIDATES) {
    if (p && existsSync(p)) return p;
  }
  return null;
}

function killTree(child) {
  if (!child || child.killed) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    try { child.kill("SIGKILL"); } catch (e) { /* 已退出 */ }
  }
}

async function findTarget() {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch (e) { /* 端口还没起来 */ }
    await sleep(200);
  }
  throw new Error("Chrome 调试端口未就绪（" + PORT + "）");
}

// 浮点归一化：同一构建下应当逐位相同，这里只抹平最后几位，避免不同 Chrome 版本的微小差异
function normalize(value) {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return value;
    return Number.isInteger(value) ? value : Math.round(value * 1e6) / 1e6;
  }
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === "object") {
    const out = {};
    for (const k of Object.keys(value)) out[k] = normalize(value[k]);
    return out;
  }
  return value;
}

function diff(a, b, path, out, eps = 1e-6) {
  if (out.length >= 12) return out;
  if (typeof a === "number" && typeof b === "number") {
    if (Math.abs(a - b) > eps) out.push(`${path}: ${a} → ${b}`);
    return out;
  }
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
    if (a !== b) out.push(`${path}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
    return out;
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    out.push(`${path}: 类型不同`);
    return out;
  }
  if (Array.isArray(a)) {
    if (a.length !== b.length) out.push(`${path}.length: ${a.length} → ${b.length}`);
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) diff(a[i], b[i], `${path}[${i}]`, out, eps);
    return out;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (!(k in a)) { out.push(`${path}.${k}: 新增 ${JSON.stringify(b[k])}`); continue; }
    if (!(k in b)) { out.push(`${path}.${k}: 缺失`); continue; }
    diff(a[k], b[k], `${path}.${k}`, out, eps);
  }
  return out;
}

let chrome = null;
let ws = null;
try {
  if (!args.has("--no-build")) {
    const build = spawnSync(process.execPath, [join(ROOT, "scripts", "build.mjs")], { cwd: ROOT, stdio: "inherit" });
    if (build.status !== 0) throw new Error("构建失败，退出码 " + build.status);
  }
  if (!existsSync(DIST)) throw new Error("找不到 dist/index.html，请先 npm run build");

  const exe = findChrome();
  if (!exe) throw new Error("找不到 Chrome，可用 CHROME_PATH 环境变量指定");

  cleanOldProfiles();
  rmSync(PROFILE, { recursive: true, force: true });
  mkdirSync(PROFILE, { recursive: true });
  chrome = spawn(exe, [
    "--headless=new",
    "--disable-gpu",
    "--enable-unsafe-swiftshader",
    "--allow-file-access-from-files",
    "--hide-scrollbars",
    "--mute-audio",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--window-size=960,540",
    "--force-device-scale-factor=1",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    "about:blank"
  ], { stdio: "ignore" });

  const wsUrl = await findTarget();
  ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let nextId = 1;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
    } else if (msg.method === "Runtime.exceptionThrown") {
      errors.push(msg.params.exceptionDetails.exception && msg.params.exceptionDetails.exception.description || msg.params.exceptionDetails.text);
    }
  };
  const send = (method, params = {}) => new Promise((resolve_, reject) => {
    const id = nextId++;
    pending.set(id, { resolve: resolve_, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) {
      throw new Error(String(r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
    }
    return r.result.value;
  };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: DETERMINISTIC_RANDOM });
  await send("Page.navigate", { url: pathToFileURL(DIST).href + `?seed=${SEED}` });
  await sleep(1500);
  for (let i = 0; i < 40; i++) {
    if (await evaluate("!!(window.__game && window.__game.game)")) break;
    await sleep(250);
  }
  if (!(await evaluate("!!(window.__game && window.__game.game)"))) {
    const fatal = await evaluate("(document.getElementById('fatal-msg') || {}).textContent || ''");
    throw new Error("游戏没有启动" + (fatal ? "：" + fatal : ""));
  }

  const raw = await evaluate(SCENARIO);
  const snapshot = normalize(JSON.parse(raw));
  if (errors.length) {
    console.error("页面抛异常：\n" + errors.join("\n"));
    process.exitCode = 1;
  }

  const s = snapshot.final;
  console.log(`冒烟：state=${s.state} wave=${s.wave} phase=${s.phase} hp=${s.hp} score=${s.score} enemies=${s.enemies.length} | draw calls=${snapshot.render.calls} tris=${snapshot.render.triangles}`);

  if (args.has("--dump") || args.has("--update")) {
    const payload = { meta: { seed: SEED, steps: ["intro", "spawned", "moved", "fired", "final"], chrome: process.env.CHROME_PATH || "" }, snapshot };
    if (args.has("--update")) {
      mkdirSync(dirname(BASELINE), { recursive: true });
      writeFileSync(BASELINE, JSON.stringify(payload, null, 2) + "\n");
      console.log("基线已更新：" + BASELINE);
    } else {
      console.log(JSON.stringify(snapshot, null, 2));
    }
  } else {
    if (!existsSync(BASELINE)) throw new Error("缺少基线 tests/smoke/expected.json，先跑一次 --update");
    const expected = JSON.parse(readFileSync(BASELINE, "utf8")).snapshot;
    const problems = diff(normalize(expected), snapshot, "snapshot", []);
    if (problems.length) {
      console.error("与基线不一致：");
      for (const line of problems) console.error("  " + line);
      process.exitCode = 1;
    } else {
      console.log("与基线一致 ✓");
    }
  }
} catch (err) {
  console.error("冒烟失败：" + (err && err.message ? err.message : err));
  process.exitCode = 1;
} finally {
  try { ws && ws.close(); } catch (e) { /* 已关闭 */ }
  killTree(chrome);
  await sleep(200);
  // 上一次异常退出时残留的 Chrome 会短暂占用 profile 目录，清不掉就算了
  for (let i = 0; i < 3; i++) {
    try {
      rmSync(PROFILE, { recursive: true, force: true });
      break;
    } catch (e) {
      await sleep(300);
    }
  }
}
