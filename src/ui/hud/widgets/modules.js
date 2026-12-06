// 模块条：履带L / 履带R / 引擎 / 炮塔环，失效变红打叉。
import { setWidth, setClass } from "../dom.js";

export function createModulesWidget(el) {
  const rows = [];
  if (el) {
    const nodes = el.querySelectorAll(".mod");
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      rows.push({
        node,
        id: node.getAttribute("data-mod"),
        fill: node.querySelector("i"),
        broken: null,
        ratio: -1
      });
    }
  }

  return {
    update(model) {
      const list = model.modules;
      if (!list) return;
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const src = list[i];
        if (!src) continue;
        if (src.broken !== row.broken) {
          row.broken = src.broken;
          setClass(row.node, "broken", src.broken);
        }
        if (src.ratio !== row.ratio) {
          row.ratio = src.ratio;
          if (row.fill) setWidth(row.fill, src.ratio);
        }
      }
    }
  };
}
