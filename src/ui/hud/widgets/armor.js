// 装甲条：白色残影缓慢追平实际血量，低血/中血切换样式。
import { setClass, setText, setWidth } from "../dom.js";

export function createArmorWidget(el) {
  let ghost = 1;
  return {
    update(model, dt) {
      const ratio = model.hp.ratio;
      setWidth(el.hpFill, ratio);
      ghost = ghost < ratio ? ratio : Math.max(ratio, ghost - dt * 0.6);
      setWidth(el.hpGhost, ghost);
      setText(el.hpNum, model.hp.text);
      setClass(el.armor, "low", model.hp.low);
      setClass(el.armor, "mid", model.hp.mid);
    }
  };
}
