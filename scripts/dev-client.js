/* 开发客户端：接 dev.mjs 的 SSE 通道，负责热重载提示、构建错误浮层与运行时状态面板。 */

(() => {
  const LINK = { connecting: "连接中…", ok: "已连接", building: "重建中…", down: "连接断开，自动重试…" };
  const ui = {
    link: LINK.connecting,
    builtAt: 0,
    panel: null,
    pre: null,
    badge: null,
    errorBox: null,
    visible: sessionStorage.getItem("dev-panel") !== "0"
  };

  const style = document.createElement("style");
  style.textContent = [
    "#dev-panel{position:fixed;right:12px;top:50%;transform:translateY(-50%);width:252px;z-index:9999;",
    "background:rgba(26,20,48,.88);color:#fff1d6;border:2px solid #1a1430;border-radius:8px;",
    "box-shadow:4px 4px 0 rgba(26,20,48,.55);font:12px/1.5 Consolas,'Courier New',monospace;",
    "pointer-events:none;overflow:hidden}",
    "#dev-panel.hidden{display:none}",
    "#dev-panel .hd{display:flex;align-items:center;justify-content:space-between;",
    "padding:4px 8px;background:#ffd23f;color:#1a1430;font-weight:700;font-size:11px;letter-spacing:.05em}",
    "#dev-panel .hd button{pointer-events:auto;cursor:pointer;border:0;background:transparent;",
    "font:700 13px/1 sans-serif;color:#1a1430;padding:0 2px}",
    "#dev-panel pre{margin:0;padding:6px 8px 8px;white-space:pre-wrap;word-break:break-all}",
    "#dev-panel .ft{padding:3px 8px 5px;font-size:11px;color:#9be8f5;border-top:1px solid rgba(255,241,214,.18)}",
    "#dev-badge{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:9999;cursor:pointer;",
    "background:#7dff9a;color:#1a1430;border:2px solid #1a1430;border-radius:6px;padding:6px 14px;",
    "font:700 13px/1.2 sans-serif;box-shadow:3px 3px 0 rgba(26,20,48,.5)}",
    "#dev-error{position:fixed;left:12px;bottom:12px;right:12px;max-height:42vh;overflow:auto;z-index:9999;",
    "background:rgba(26,20,48,.94);color:#ffd9d9;border:2px solid #e63946;border-radius:8px;padding:10px 12px;",
    "font:12px/1.5 Consolas,'Courier New',monospace;white-space:pre-wrap}",
    "#dev-error b{color:#ff9f1c;display:block;margin-bottom:4px;font-family:sans-serif}"
  ].join("");
  document.head.appendChild(style);

  // ---------- 热重载 ----------
  function setLink(text) {
    ui.link = text;
    render();
  }

  function isPlaying() {
    const g = window.__game;
    try {
      return !!(g && g.state().state === "PLAYING");
    } catch {
      return false;
    }
  }

  function reloadOrNotify() {
    if (isPlaying() && ui.badge) return;
    if (isPlaying()) showBadge();
    else location.reload();
  }

  function showBadge() {
    if (ui.badge) return;
    const b = document.createElement("button");
    b.id = "dev-badge";
    b.textContent = "代码已更新 · 点这里或按 R 重载";
    b.addEventListener("click", () => location.reload());
    document.body.appendChild(b);
    ui.badge = b;
  }

  function clearBadge() {
    if (!ui.badge) return;
    ui.badge.remove();
    ui.badge = null;
  }

  function showBuildError(data) {
    clearBadge();
    const text = (data && data.errors ? data.errors : []).map((e) => e.text || String(e)).join("\n\n");
    if (!ui.errorBox) {
      ui.errorBox = document.createElement("div");
      ui.errorBox.id = "dev-error";
      document.body.appendChild(ui.errorBox);
    }
    ui.errorBox.innerHTML = "";
    const title = document.createElement("b");
    title.textContent = "构建失败（修好后页面会自动刷新）";
    ui.errorBox.appendChild(title);
    ui.errorBox.appendChild(document.createTextNode(text || "未知错误"));
    setLink("构建失败");
  }

  function clearBuildError() {
    if (!ui.errorBox) return;
    ui.errorBox.remove();
    ui.errorBox = null;
  }

  function connect() {
    const es = new EventSource("/__dev/events");
    es.addEventListener("hello", () => setLink(LINK.ok));
    es.addEventListener("building", () => setLink(LINK.building));
    es.addEventListener("build-ok", () => {
      ui.builtAt = Date.now();
      clearBuildError();
      setLink(LINK.ok);
      reloadOrNotify();
    });
    es.addEventListener("build-error", (e) => {
      let data = null;
      try {
        data = JSON.parse(e.data);
      } catch {
        data = { errors: [{ text: String(e.data) }] };
      }
      showBuildError(data);
    });
    es.onerror = () => setLink(LINK.down);
  }

  // ---------- 状态面板 ----------
  function ensurePanel() {
    const panel = document.createElement("div");
    panel.id = "dev-panel";
    panel.innerHTML =
      '<div class="hd"><span>DEV · 实时状态</span><button type="button" title="隐藏（F8 再开）">×</button></div>' +
      "<pre></pre>" +
      '<div class="ft"></div>';
    panel.querySelector("button").addEventListener("click", () => setVisible(false));
    document.body.appendChild(panel);
    ui.panel = panel;
    ui.pre = panel.querySelector("pre");
    setVisible(ui.visible);
  }

  function setVisible(on) {
    ui.visible = on;
    sessionStorage.setItem("dev-panel", on ? "1" : "0");
    if (ui.panel) ui.panel.classList.toggle("hidden", !on);
  }

  function pad(label) {
    return (label + "        ").slice(0, 8);
  }

  function fmt(n) {
    if (typeof n !== "number" || !isFinite(n)) return "—";
    return String(Math.round(n));
  }

  function sample() {
    const g = window.__game;
    if (!g) return "游戏还没启动（window.__game 未就绪）";
    let s;
    try {
      s = g.state();
    } catch (e) {
      return "state() 抛错：" + e.message;
    }
    const lines = [
      pad("state") + s.state + (s.phase ? " · " + s.phase : ""),
      pad("wave") + s.wave + "   剩余 " + fmt(s.remaining),
      pad("hp") + fmt(s.hp) + " / " + fmt(s.maxHp) + (s.alive ? "" : "  (已阵亡)"),
      pad("score") + fmt(s.score) + "   ×" + Number(s.multiplier || 1).toFixed(2) + "   连击 " + fmt(s.combo),
      pad("kills") + fmt(s.kills) + "   命中 " + Math.round((s.accuracy || 0) * 100) + "%",
      pad("场上") + (s.enemies ? s.enemies.length : 0) + " 敌   时间×" + Number(s.timeScale || 1).toFixed(2),
      pad("render") + fmt(s.drawCalls) + " calls · " + fmt(s.triangles) + " tris",
      pad("fps") + fps.toFixed(1)
    ];
    return lines.join("\n");
  }

  let fps = 0;
  let frames = 0;
  let fpsAt = performance.now();
  function tickFps(now) {
    frames++;
    if (now - fpsAt >= 500) {
      fps = (frames * 1000) / (now - fpsAt);
      frames = 0;
      fpsAt = now;
    }
    requestAnimationFrame(tickFps);
  }
  requestAnimationFrame(tickFps);

  function render() {
    if (!ui.pre) return;
    ui.pre.textContent = sample();
    const ft = ui.panel.querySelector(".ft");
    const when = ui.builtAt ? "构建 " + new Date(ui.builtAt).toLocaleTimeString() : "";
    ft.textContent = ui.link + (when ? " · " + when : "") + " · F8 开关";
  }

  function hookKeys() {
    window.addEventListener("keydown", (e) => {
      if (e.code === "F8") {
        e.preventDefault();
        setVisible(!ui.visible);
        return;
      }
      if (e.code === "KeyR" && ui.badge) {
        location.reload();
      }
    });
  }

  ensurePanel();
  hookKeys();
  connect();
  setInterval(render, 250);
  render();
})();
