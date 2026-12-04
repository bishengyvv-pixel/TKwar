// Boss 血条：只在 Boss 存活时出现。
import { setClass, setText, setWidth } from "../dom.js";

export function createBossWidget(el) {
  return {
    update(model) {
      const b = model.boss;
      setClass(el.boss, "hidden", !b.visible);
      if (!b.visible) return;
      setWidth(el.bossFill, b.ratio);
      setText(el.bossName, b.name);
    }
  };
}
