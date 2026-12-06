// 载具档案：模块化受击的唯一数据源（16-hitlab.md §5）。
// 约定（新增车型必须齐全，否则测试台/实战都会静默漏判）：
//   modules  与 modules.js 同构：box[x0,y0,z0,x1,y1,z1] / armor{front,side,rear,top} / hp / structural / repair
//   order    命中优先序（越外层越靠上越先判）
//   turretIds 跟炮塔一起转的盒子
import { CFG } from "../../config.js";

export const VEHICLES = {
  "tiger-h1": {
    id: "tiger-h1",
    name: "虎式 H1",
    model: "tank",
    centerY: 1.2,
    heading: 0,
    turretYaw: 0,
    order: ["turret", "turretRing", "trackL", "trackR", "engine", "hullFront", "hullRear"],
    turretIds: ["turret", "turretRing"],
    modules: {
      turret: {
        name: "炮塔",
        structural: true,
        box: [-1.15, 1.45, -0.95, 1.15, 2.3, 1.05],
        armor: { front: 120, side: 80, rear: 80, top: 25 }
      },
      turretRing: {
        name: "炮塔环",
        box: [-0.62, 1.15, -0.62, 0.62, 1.62, 0.62],
        armor: { front: 80, side: 80, rear: 80, top: 80 },
        hp: 40,
        repair: 6
      },
      trackL: {
        name: "左履带",
        box: [-1.55, 0, -1.95, -0.95, 0.72, 1.75],
        armor: { front: 30, side: 30, rear: 30, top: 30 },
        hp: 60,
        repair: 5
      },
      trackR: {
        name: "右履带",
        box: [0.95, 0, -1.95, 1.55, 0.72, 1.75],
        armor: { front: 30, side: 30, rear: 30, top: 30 },
        hp: 60,
        repair: 5
      },
      engine: {
        name: "发动机",
        box: [-1, 0.3, -1.85, 1, 1.3, -0.45],
        armor: { front: 40, side: 40, rear: 40, top: 25 },
        hp: 80,
        repair: 8
      },
      hullFront: {
        name: "车体前部",
        structural: true,
        box: [-1.1, 0.35, 0.25, 1.1, 1.35, 1.85],
        armor: { front: 100, side: 80, rear: 80, top: 25 }
      },
      hullRear: {
        name: "车体后部",
        structural: true,
        box: [-1.1, 0.35, -1.9, 1.1, 1.35, -0.35],
        armor: { front: 80, side: 60, rear: 60, top: 25 }
      }
    }
  }
};

export const DEFAULT_VEHICLE = "tiger-h1";

export function getVehicle(id) {
  const v = VEHICLES[id];
  if (v) return v;
  if (id) console.warn("[vehicle] 未知载具 id：" + id + "，回退到 " + DEFAULT_VEHICLE);
  return VEHICLES[DEFAULT_VEHICLE];
}

// 结构值沿用玩家的 maxHp（A 案 160，16-hitlab.md §5 与 15 号文档一致）
export const STRUCTURE = CFG.player.maxHp;
