// 开发服务器：esbuild watch 增量构建 + SSE 热重载 + 运行时状态面板。
// 只在 `npm run dev` 时使用；生产构建仍走 scripts/build.mjs，产物里不会带这份脚本。
import http from "node:http";
import { readFile, copyFile, mkdir } from "node:fs/promises";
import { watch } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { context } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const entry = path.join(root, "src/main.js");
const indexPath = path.join(root, "index.html");
const clientPath = path.join(root, "scripts/dev-client.js");
const HOST = "127.0.0.1";
const PORT = Number(process.env.PORT || 5173);

await mkdir(dist, { recursive: true });
await copyFile(indexPath, path.join(dist, "index.html"));

// ---------- SSE：向所有打开的页面广播构建状态 ----------
const clients = new Set();

function send(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data || {})}\n\n`);
}

function broadcast(event, data) {
  for (const res of clients) send(res, event, data);
}

function formatErrors(errors) {
  return errors
    .map((e) => {
      const loc = e.location ? `${path.relative(root, e.location.file)}:${e.location.line}:${e.location.column}` : "build";
      return `${loc}  ${e.text}`;
    })
    .join("\n");
}

// ---------- esbuild：watch 模式，构建结果转成事件 ----------
let firstBuildResolve;
const firstBuild = new Promise((resolve) => { firstBuildResolve = resolve; });
let built = false;

const ctx = await context({
  entryPoints: [entry],
  bundle: true,
  format: "iife",
  target: "es2020",
  outfile: path.join(dist, "game.js"),
  sourcemap: "inline",
  loader: { ".ogg": "dataurl" },
  logLevel: "silent",
  plugins: [
    {
      name: "dev-events",
      setup(build) {
        build.onStart(() => broadcast("building", {}));
        build.onEnd((result) => {
          if (result.errors.length) {
            console.error("\n构建失败：\n" + formatErrors(result.errors) + "\n");
            broadcast("build-error", { errors: result.errors.map((e) => ({ text: formatErrors([e]) })) });
          } else {
            broadcast("build-ok", { at: Date.now() });
          }
          if (!built) {
            built = true;
            firstBuildResolve();
          }
        });
      }
    }
  ]
});
await ctx.watch();
await firstBuild;
console.log("首次构建完成");

// index.html 不在 esbuild 的依赖图里，单独监听并重新拷贝
let htmlTimer = 0;
watch(indexPath, () => {
  clearTimeout(htmlTimer);
  htmlTimer = setTimeout(async () => {
    try {
      await copyFile(indexPath, path.join(dist, "index.html"));
      console.log("index.html 已同步");
      broadcast("build-ok", { html: true });
    } catch (err) {
      broadcast("build-error", { errors: [{ text: "复制 index.html 失败：" + err.message }] });
    }
  }, 120);
});

// ---------- 静态服务器 ----------
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

function notFound(res, message = "404") {
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
  res.end(message);
}

async function serveFile(res, file, type) {
  try {
    const data = await readFile(file);
    res.writeHead(200, {
      "content-type": type || MIME[path.extname(file)] || "application/octet-stream",
      "cache-control": "no-store"
    });
    res.end(data);
  } catch (err) {
    notFound(res, err.code === "ENOENT" ? `找不到 ${path.relative(root, file)}` : String(err.message));
  }
}

// 开发页把客户端脚本注到 </body> 前；dist/index.html 本身保持干净
async function serveIndex(res) {
  try {
    let html = await readFile(path.join(dist, "index.html"), "utf8");
    const tag = '<script src="/__dev/client.js"></script>\n';
    html = html.includes("</body>") ? html.replace("</body>", tag + "</body>") : html + tag;
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    res.end(html);
  } catch (err) {
    notFound(res, "dist/index.html 还没生成：" + err.message);
  }
}

function serveEvents(req, res) {
  res.writeHead(200, {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-store",
    connection: "keep-alive",
    "x-accel-buffering": "no"
  });
  res.write("retry: 1000\n\n");
  send(res, "hello", { port: PORT });
  clients.add(res);
  req.on("close", () => clients.delete(res));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || HOST}`);
  const pathname = decodeURIComponent(url.pathname);

  if (pathname === "/__dev/events") return serveEvents(req, res);
  if (pathname === "/__dev/client.js") return serveFile(res, clientPath, MIME[".js"]);
  if (pathname === "/" || pathname === "/index.html") return serveIndex(res);

  const file = path.resolve(dist, "." + pathname);
  if (!file.startsWith(dist)) return notFound(res, "403");
  return serveFile(res, file);
});

const ping = setInterval(() => {
  for (const res of clients) res.write(": ping\n\n");
}, 15000);
ping.unref();

server.listen(PORT, HOST, () => {
  console.log(`dev server: http://${HOST}:${PORT}`);
  console.log("热重载：改 src/ 或 index.html 后页面会自动刷新（游戏进行中会先提示按 R）");
  console.log("状态面板：F8 开关");
});

async function shutdown() {
  clearInterval(ping);
  for (const res of clients) res.end();
  server.close();
  await ctx.dispose();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
