// 主炮装填环（准星样式与就绪态由 crosshair.js 负责）。
// 9 秒装填期间环中心显示剩余秒数，避免玩家误以为卡死。
import { setClass, setText } from "../dom.js";

const RELOAD_R = 40;
const RELOAD_C = Math.PI * 2 * RELOAD_R;

export function createReloadWidget(el) {
  el.reloadArc.style.strokeDasharray = String(RELOAD_C);
  let offset = -1;
  let label = null;
  return {
    update(model) {
      const off = Math.round(RELOAD_C * (1 - model.reload.progress));
      if (off !== offset) {
        offset = off;
        el.reloadArc.style.strokeDashoffset = String(off);
      }
      setClass(el.reload, "ready", model.reload.ready);
      setClass(el.reload, "loading", !model.reload.ready);
      if (model.reload.text !== label) {
        label = model.reload.text;
        setText(el.reloadLabel, label);
      }
    }
  };
}
