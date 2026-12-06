// 弹药档案：受击测试台与实战共用的唯一数据源（16-hitlab.md §4）。
// pen 是"垂直穿深"，斜入射由 modules.effectiveThickness 的 1/cosθ 折算。
// kind 决定结算分支：ap / he / mg（必须落在 PEN 表里已有的四类内）。
export const AMMO = {
  "kwk36-ap": {
    id: "kwk36-ap",
    name: "88mm AP",
    kind: "ap",
    caliber: 88,
    pen: 140,
    damage: 260,
    tracer: 0xffd27a,
    impact: "spark",
    sound: "cannon"
  },
  "kwk36-he": {
    id: "kwk36-he",
    name: "88mm HE",
    kind: "he",
    caliber: 88,
    pen: 60,
    damage: 120,
    tracer: 0xff9f1c,
    impact: "burst",
    sound: "cannon"
  },
  "mg-792": {
    id: "mg-792",
    name: "7.92mm 机枪",
    kind: "mg",
    caliber: 7.92,
    pen: 10,
    damage: 5,
    tracer: 0xfff1d6,
    impact: "spark",
    sound: "mg"
  },
  "mortar-he": {
    id: "mortar-he",
    name: "80mm 迫击炮",
    kind: "he",
    caliber: 80,
    pen: 60,
    damage: 22,
    tracer: 0xff6b6b,
    impact: "burst",
    sound: "explode"
  }
};

export const AMMO_ORDER = ["kwk36-ap", "kwk36-he", "mg-792", "mortar-he"];
export const DEFAULT_AMMO = "kwk36-ap";

// 未知 id 回退到默认弹药（16-hitlab.md §12）
export function getAmmo(id) {
  const hit = AMMO[id];
  if (hit) return hit;
  if (id) console.warn("[ammo] 未知弹药 id：" + id + "，回退到 " + DEFAULT_AMMO);
  return AMMO[DEFAULT_AMMO];
}
