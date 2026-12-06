// 玩家坦克的模块化受击模型（战争雷霆式 L2，P0 子集）。
// 纯逻辑：不引用 Three.js，不碰 DOM；所有随机走注入的 rng，测试可复现。
//
// 坐标系：车体局部，x 向右、y 向上、z 向前；车体只有 yaw，炮塔模块再按 turretYaw 转一次。
// P0 只做 4 个可失效模块（左右履带、发动机、炮塔环）+ 3 个纯结构部位（车头/车尾/炮塔），
// 乘员、弹药架、炮闩、观瞄、燃料留给 P1/P2（见 docs/design/15-module-damage.md §11）。

import { CFG } from "../../config.js";
import { VEHICLES, DEFAULT_VEHICLE } from "../vehicles/index.js";

// 模块表来自载具档案（16-hitlab.md §5）：实战默认取虎式 H1，测试台可传别的车。
export const PROFILE = VEHICLES[DEFAULT_VEHICLE];
export const MODULES = PROFILE.modules;
export const ORDER = PROFILE.order;

// 可失效模块 = 带 hp 的部位；纯结构部位（车头/车尾/炮塔）只分担结构伤害
export const MODULE_IDS = ORDER.filter((id) => MODULES[id].hp > 0);

// 敌人弹种的穿深（mm），对应 15 号文档 §4.3
export const PEN = { mg: 10, ap: 45, he: 60, boss: 140, ram: 999 };

export function createModuleState(profile = PROFILE) {
  const state = { list: {}, brokenCount: 0, profile };
  for (const id of profile.order) {
    const mod = profile.modules[id];
    if (!mod || !(mod.hp > 0)) continue;
    state.list[id] = { hp: mod.hp, max: mod.hp, broken: false };
  }
  return state;
}

function contains(box, x, y, z, pad = 0.06) {
  return x >= box[0] - pad && x <= box[3] + pad && y >= box[1] - pad && y <= box[4] + pad && z >= box[2] - pad && z <= box[5] + pad;
}

// 世界点 → 车体局部（只有 yaw，逆变换 = 平移后用 -heading 旋转）
export function toLocal(hit, pos, heading) {
  const dx = hit.x - pos.x;
  const dz = hit.z - pos.z;
  const c = Math.cos(-heading);
  const s = Math.sin(-heading);
  return { x: dx * c + dz * s, y: hit.y || 0, z: -dx * s + dz * c };
}

// 炮塔模块跟着炮塔转：把点绕 y 轴反向转 -turretYaw
function unturret(p, turretYaw) {
  const c = Math.cos(-turretYaw);
  const s = Math.sin(-turretYaw);
  return { x: p.x * c + p.z * s, y: p.y, z: -p.x * s + p.z * c };
}

// 按入射方向选命中面
export function faceOf(dirLocal) {
  const ax = Math.abs(dirLocal.x);
  const ay = Math.abs(dirLocal.y);
  const az = Math.abs(dirLocal.z);
  if (az >= ax && az >= ay) return dirLocal.z < 0 ? "front" : "rear";
  if (ax >= ay) return dirLocal.x < 0 ? "right" : "left";
  return dirLocal.y < 0 ? "top" : "bottom";
}

function thicknessOf(mod, face) {
  const a = mod.armor;
  if (face === "top" || face === "bottom") return a.top;
  if (face === "left" || face === "right") return a.side;
  return face === "front" ? a.front : a.rear;
}

// 找命中模块；返回 { id, mod, face, thickness } 或 null
export function pickModule(hit, pos, heading, turretYaw, profile = PROFILE) {
  const p = toLocal(hit, pos, heading);
  const dirLocal = toLocal({ x: hit.x + (hit.dx || 0), y: (hit.y || 0) + (hit.dy || 0), z: hit.z + (hit.dz || 0) }, pos, heading);
  const d = { x: dirLocal.x - p.x, y: dirLocal.y - p.y, z: dirLocal.z - p.z };
  const turretIds = profile.turretIds || [];
  for (const id of profile.order) {
    const mod = profile.modules[id];
    if (!mod) continue;
    const turn = turretIds.indexOf(id) >= 0;
    const q = turn ? unturret(p, turretYaw) : p;
    if (contains(mod.box, q.x, q.y, q.z)) {
      const dl = turn ? unturret(d, turretYaw) : d;
      const face = faceOf(dl);
      return { id, mod, face, thickness: thicknessOf(mod, face), point: q };
    }
  }
  return null;
}

// 等效厚度：斜入射按 1/cosθ 放大（用面法线与入射方向的夹角）
export function effectiveThickness(mod, face, dirLocal) {
  const t = thicknessOf(mod, face);
  const axis = face === "front" || face === "rear" ? "z" : face === "top" || face === "bottom" ? "y" : "x";
  const cos = Math.abs(dirLocal[axis] || 0.2);
  return t / Math.max(0.2, cos);
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// 结算一次命中，返回给上层做表现的摘要
// 兼容两种调用：resolveHit(event, state, rng) 与 resolveHit(event, state, profile, rng)
export function resolveHit(event, modules, arg3 = Math.random, arg4) {
  const rng = typeof arg3 === "function" ? arg3 : typeof arg4 === "function" ? arg4 : Math.random;
  const profile = arg3 && typeof arg3 === "object" ? arg3 : modules.profile || PROFILE;
  const out = {
    penetrated: false,
    moduleId: null,
    face: null,
    thickness: 0,
    pen: event.pen || 0,
    structureLoss: 0,
    broke: null,
    text: "未击穿"
  };
  const hit = { x: event.x, y: event.y || 0.9, z: event.z, dx: event.dx || 0, dy: event.dy || 0, dz: event.dz || 0 };
  const pick = pickModule(hit, event.pos, event.heading, event.turretYaw || 0, profile);
  const kind = event.kind || "he";

  if (!pick) {
    // 没打到车体：按爆炸溅射算结构
    out.structureLoss = kind === "he" ? event.amount * 0.15 : kind === "mg" ? 1 : event.amount * 0.05;
    out.text = "未命中车体";
    return out;
  }

  const dirLocal = toLocal({ x: hit.x + hit.dx, y: hit.y + hit.dy, z: hit.z + hit.dz }, event.pos, event.heading);
  const base = toLocal({ x: hit.x, y: hit.y, z: hit.z }, event.pos, event.heading);
  const dir = { x: dirLocal.x - base.x, y: dirLocal.y - base.y, z: dirLocal.z - base.z };
  const th = effectiveThickness(pick.mod, pick.face, dir);
  out.moduleId = pick.id;
  out.face = pick.face;
  out.thickness = Math.round(th);

  if (out.pen < th) {
    // 未击穿：HE 扣 15% 结构，机枪磨 1 点，AP 只溅火花
    out.structureLoss = kind === "he" ? event.amount * 0.15 : kind === "mg" ? 1 : 0;
    // 只有斜入射才叫跳弹；垂直命中但穿深不足是"未击穿"
    const axis = pick.face === "front" || pick.face === "rear" ? "z" : pick.face === "top" || pick.face === "bottom" ? "y" : "x";
    const cos = Math.abs(dir[axis] || 0.2);
    out.text = cos < 0.4 ? "跳弹" : "未击穿";
    return out;
  }

  out.penetrated = true;
  out.text = "击穿";
  const mod = profile.modules[pick.id];

  if (!mod.structural) {
    const st = modules.list[pick.id];
    if (!st.broken) {
      if (modules.brokenCount >= 2 && st.hp > 0) {
        // 已有 2 个模块失效：不再新增失效，改成结构伤害
        out.structureLoss = event.amount * 0.5;
        return out;
      }
      st.hp = Math.max(0, st.hp - event.amount);
      if (st.hp === 0) {
        st.broken = true;
        modules.brokenCount += 1;
        out.broke = pick.id;
      }
    }
    out.structureLoss = event.amount * 0.1;
  } else {
    // 结构部位：直接吃结构伤害
    out.structureLoss = event.amount * (kind === "he" ? 0.55 : 0.3);
  }

  // 击穿时乘员伤亡的 P0 简化：只影响结构，不影响系数（乘员系统在 P1）
  if (kind === "he" && rng() < 0.15) out.structureLoss += event.amount * 0.2;
  out.structureLoss = Math.max(0, out.structureLoss);
  return out;
}

// 模块失效 → 运动/武器系数（含 15 号文档 §9 的最低可用性）
export function moduleEffects(modules, stats) {
  const m = { speed: 1, accel: 1, turn: 1, turret: 1 };
  const L = modules.list;
  if (L.trackL.broken && L.trackR.broken) {
    m.speed *= 0.35;
    m.turn *= 0.35;
  } else if (L.trackL.broken || L.trackR.broken) {
    m.speed *= 0.35;
    m.turn *= 0.4;
  }
  if (L.engine.broken) {
    m.speed *= 0.5;
    m.accel *= 0.4;
  }
  if (L.turretRing.broken) m.turret *= 0.35;
  // 最低可用性：极速不低于 30%，炮塔不低于 0.08 rad/s
  m.speed = Math.max(0.3, m.speed);
  // 下限：换算回单圈炮塔转速不低于 0.08 rad/s（只兜底，不做增益）
  const rate = CFG.player.turretRate * ((stats && stats.traverseMul) || 1);
  const floor = 0.08 / Math.max(1e-6, rate);
  if (floor <= 1 && m.turret < floor) m.turret = floor;
  return m;
}

export function brokenList(modules) {
  return MODULE_IDS.filter((id) => modules.list[id].broken);
}

export { clamp };
