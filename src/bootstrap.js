// 启动：WebGL 检测、实例化 Game、装调试钩子；失败时显示提示面板。
import { Game } from "./game/game.js";
import { installDebug } from "./game/debug.js";
import { NO_WEBGL, showFatal } from "./ui/fatal.js";
import { runLineup } from "./dev/lineup.js";
import { enterRange } from "./dev/range.js";
import { enterBench } from "./dev/bench.js";
import { enterSfxLab } from "./dev/sfx-lab.js";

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
  // ?sfxp：音效试听台（A/B 总线 + 逐事件试听），见 docs/audio/sfx-impact-plan.md
  if (location.search.indexOf("sfxp") >= 0) {
    try {
      enterSfxLab(game);
    } catch (e) {
      showFatal("试听台启动失败：" + (e && e.message ? e.message : e));
    }
  }
  // 标题页的「受击测试台」按钮（16-hitlab.md）：与 ?range 走同一入口
  game.enterBench = () => {
    try {
      enterBench(game);
    } catch (e) {
      showFatal("测试台启动失败：" + (e && e.message ? e.message : e));
    }
  };
  // ?range：受击测试台（默认）与靶场（&mode=drive），见 docs/design/16-hitlab.md
  if (location.search.indexOf("range") >= 0) {
    const drive = /[?&]mode=drive\b/.test(location.search);
    if (drive) {
      try {
        enterRange(game);
      } catch (e) {
        showFatal("测试台启动失败：" + (e && e.message ? e.message : e));
      }
    } else {
      game.enterBench();
    }
  }
}
