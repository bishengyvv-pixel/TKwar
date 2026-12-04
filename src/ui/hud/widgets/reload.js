// 主炮装填环 + 准星就绪态（准星居中由 CSS 负责）。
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
      setClass(el.cross, "ready", model.reload.ready);
    }
  };
}
