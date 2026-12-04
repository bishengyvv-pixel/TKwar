// 主炮装填环（准星样式与就绪态由 crosshair.js 负责）。
import { setClass } from "../dom.js";

const RELOAD_R = 40;
const RELOAD_C = Math.PI * 2 * RELOAD_R;

export function createReloadWidget(el) {
  el.reloadArc.style.strokeDasharray = String(RELOAD_C);
  let offset = -1;
  return {
    update(model) {
      const off = Math.round(RELOAD_C * (1 - model.reload.progress));
      if (off !== offset) {
        offset = off;
        el.reloadArc.style.strokeDashoffset = String(off);
      }
      setClass(el.reload, "ready", model.reload.ready);
    }
  };
}
