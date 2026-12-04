// 双层准星：
//   #crosshair（外层大环）= 玩家瞄准点的屏幕投影，跟视角立即响应；
//   #crosshair-gun（内层小环）= 炮塔实际朝向的投影，按 turretRate 追，所以会拖后。
// 两环重合成一线时开炮，弹道正对玩家看的方向。
import { setClass } from "../dom.js";

function round1(n) {
  return Math.round(n * 10) / 10;
}

export function createCrosshairWidget(el) {
  // 只在偏移变化时写 transform，静止时零样式写入
  const slots = {
    aim: { x: 0, y: 0 },
    gun: { x: 0, y: 0 }
  };

  function place(node, slot, x, y) {
    const s = slots[slot];
    if (x === s.x && y === s.y) return;
    s.x = x;
    s.y = y;
    node.style.transform = "translate(" + x + "vw, " + y + "vh)";
  }

  return {
    update(model) {
      setClass(el.cross, "ready", model.reload.ready);

      const a = model.aim;
      // 投影失败的极端情况（瞄准点在相机背后）退回屏幕正中
      const ax = a.on ? a.x : 50;
      const ay = a.on ? a.y : 50;
      place(el.cross, "aim", round1(ax - 50), round1(ay - 50));

      const g = model.gun;
      setClass(el.crossGun, "hidden", !g.on);
      setClass(el.crossGun, "aligned", g.aligned);
      place(el.crossGun, "gun", round1(g.x - 50), round1(g.y - 50));
    }
  };
}
