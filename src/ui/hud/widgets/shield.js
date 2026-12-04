// 护盾：只有拿到护盾升级后才显示，展示充能进度与就绪状态。
import { setClass, setText, setWidth } from "../dom.js";

export function createShieldWidget(el) {
  return {
    update(model) {
      const s = model.shield;
      setClass(el.shield, "hidden", !s.visible);
      if (!s.visible) return;
      setWidth(el.shieldFill, s.progress);
      setText(el.shieldText, s.text);
      setClass(el.shield, "ready", s.ready);
    }
  };
}
