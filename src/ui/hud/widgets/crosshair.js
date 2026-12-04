// 双层准星：中心小圆环 = 玩家实时瞄准（屏幕中心，跟鼠标立即响应）；
// 外圈大圆环 = 炮口实际朝向（炮塔按 turretRate 转，所以会拖后）。
// 两环重合成一线时开炮，弹道正对玩家看的方向。
import { setClass } from "../dom.js";

export function createCrosshairWidget(el) {
  let x = 0;
  let y = 0;

  return {
    update(model) {
      setClass(el.cross, "ready", model.reload.ready);

      const g = model.gun;
      setClass(el.crossGun, "hidden", !g.on);
      setClass(el.crossGun, "aligned", g.aligned);

      // 只在变化时写 transform，避免每帧重排
      const nx = Math.round((g.x - 50) * 10) / 10;
      const ny = Math.round((g.y - 50) * 10) / 10;
      if (nx !== x || ny !== y) {
        x = nx;
        y = ny;
        el.crossGun.style.transform = "translate(" + x + "vw, " + y + "vh)";
      }
    }
  };
}
