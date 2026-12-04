// 启动：WebGL 检测、实例化 Game、装调试钩子；失败时显示提示面板。
import { Game } from "./game/game.js";
import { installDebug } from "./game/debug.js";
import { NO_WEBGL, showFatal } from "./ui/fatal.js";
import { runLineup } from "./dev/lineup.js";

// ?nowebgl 仅用于验证提示面板
function webglAvailable() {
  if (location.search.indexOf("nowebgl") >= 0) return false;
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch (e) {
    return false;
  }
}

export function boot() {
  const btn = document.getElementById("fatal-btn");
  if (btn) btn.addEventListener("click", () => location.reload());
  if (location.search.indexOf("lineup") >= 0) {
    runLineup();
    return;
  }
  if (!webglAvailable()) {
    showFatal(NO_WEBGL);
    return;
  }
  let game;
  try {
    game = new Game(document.getElementById("game"));
  } catch (e) {
    showFatal("启动失败：" + (e && e.message ? e.message : e));
    return;
  }
  installDebug(game);
}
