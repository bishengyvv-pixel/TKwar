// 受击测试台的命中构造：把"部位 + 方位 + 角度"换算成一次命中事件（纯逻辑，不碰 Three.js）。
// 约定：车体局部 x 向右、y 向上、z 向前；正面朝 +z，与 sim/player/modules.js 的包围盒一致。
import { MODULES, effectiveThickness } from "./modules.js";
import { getVehicle, DEFAULT_VEHICLE } from "../vehicles/index.js";

export const FACES = ["front", "rear", "left", "right", "top"];

export const FACE_NAME = {
  front: "正面",
  rear: "后面",
  left: "左侧",
  right: "右侧",
  top: "顶部"
};

// 炮弹入射方向（指向车体内部）
export const FACE_DIR = {
  front: [0, 0, -1],
  rear: [0, 0, 1],
  left: [1, 0, 0],
  right: [-1, 0, 0],
  top: [0, -1, 0]
};

// 面上的中心点（局部坐标）
export function faceCenter(box, face) {
  const cx = (box[0] + box[3]) / 2;
  const cy = (box[1] + box[4]) / 2;
  const cz = (box[2] + box[5]) / 2;
  switch (face) {
    case "front":
      return { x: cx, y: cy, z: box[5] };
    case "rear":
      return { x: cx, y: cy, z: box[2] };
    case "left":
      return { x: box[0], y: cy, z: cz };
    case "right":
      return { x: box[3], y: cy, z: cz };
    case "top":
      return { x: cx, y: box[4], z: cz };
    default:
      return { x: cx, y: cy, z: cz };
  }
}

// 绕 y 轴旋转（右手系，向下看顺时针为正）
export function rotateY(v, a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c };
}

// 构造一次局部空间的命中：命中点在指定面上，方向按 angle（弧度）偏斜。
// angle 只对水平面内的方位生效，顶攻固定垂直向下。
export function buildShot({ moduleId, face = "front", angle = 0 }) {
  const mod = MODULES[moduleId];
  if (!mod) throw new Error("未知部位：" + moduleId);
  const p = faceCenter(mod.box, face);
  const d = FACE_DIR[face];
  const base = { x: d[0], y: d[1], z: d[2] };
  const dir = face === "top" ? base : rotateY(base, angle);
  return { x: p.x, y: p.y, z: p.z, dx: dir.x, dy: dir.y, dz: dir.z };
}

// 局部命中 → 世界命中（车体只有 yaw）
export function toWorld(shot, pos, heading) {
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  return {
    x: pos.x + shot.x * c + shot.z * s,
    y: shot.y,
    z: pos.z - shot.x * s + shot.z * c,
    dx: shot.dx * c + shot.dz * s,
    dy: shot.dy,
    dz: -shot.dx * s + shot.dz * c
  };
}

// 方位是否适合当前角度：角度太大时入射面会从"正面"变成"侧面"，测试台提示用
export function faceAtAngle(face, angle) {
  if (face === "top") return "top";
  const a = Math.abs(angle);
  if (a >= Math.PI / 4) return face === "front" || face === "rear" ? "side" : "front";
  return face;
}

// ---------- 射线 → 模块（16-hitlab.md §3.1） ----------

function toLocalDir(dir, heading) {
  const c = Math.cos(-heading);
  const s = Math.sin(-heading);
  return { x: dir.x * c + dir.z * s, y: dir.y, z: -dir.x * s + dir.z * c };
}

// slab 法：返回最小正 t，未命中返回 null
export function rayBox(o, d, box, pad = 0) {
  let tmin = -Infinity;
  let tmax = Infinity;
  const lo = [box[0] - pad, box[1] - pad, box[2] - pad];
  const hi = [box[3] + pad, box[4] + pad, box[5] + pad];
  const oo = [o.x, o.y, o.z];
  const dd = [d.x, d.y, d.z];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(dd[i]) < 1e-9) {
      if (oo[i] < lo[i] || oo[i] > hi[i]) return null;
      continue;
    }
    const inv = 1 / dd[i];
    let t1 = (lo[i] - oo[i]) * inv;
    let t2 = (hi[i] - oo[i]) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (tmax < 0) return null;
  return tmin > 0 ? tmin : tmax;
}

// 命中点贴近盒子的哪一面（局部坐标）
function nearestFace(box, p) {
  const d = [Math.abs(p.x - box[0]), Math.abs(box[3] - p.x), Math.abs(p.y - box[1]), Math.abs(box[4] - p.y), Math.abs(p.z - box[2]), Math.abs(box[5] - p.z)];
  const names = ["left", "right", "bottom", "top", "rear", "front"];
  let best = 0;
  for (let i = 1; i < d.length; i++) if (d[i] < d[best]) best = i;
  return names[best];
}

// 世界射线 → 最近的模块（返回 { id, mod, face, thickness, point, t } 或 null）
export function rayModule(origin, dir, pose = {}, profile) {
  const prof = profile || getVehicle(pose.vehicle || DEFAULT_VEHICLE);
  const pos = pose.pos || { x: 0, z: 0 };
  const heading = pose.heading || 0;
  const turretYaw = pose.turretYaw || 0;
  const lo = {
    x: origin.x - pos.x,
    y: origin.y,
    z: origin.z - pos.z
  };
  const o = toLocalDir({ x: lo.x, z: lo.z }, heading);
  o.y = lo.y;
  const d = toLocalDir(dir, heading);
  const turretIds = prof.turretIds || [];
  let best = null;
  for (const id of prof.order) {
    const mod = prof.modules[id];
    if (!mod) continue;
    const turn = turretIds.indexOf(id) >= 0;
    const box = mod.box;
    let oo = o;
    let dd = d;
    if (turn) {
      // 炮塔盒：把射线转进炮塔局部（绕 y 轴 -turretYaw）
      const c = Math.cos(-turretYaw);
      const s = Math.sin(-turretYaw);
      oo = { x: o.x * c + o.z * s, y: o.y, z: -o.x * s + o.z * c };
      dd = { x: d.x * c + d.z * s, y: d.y, z: -d.x * s + d.z * c };
    }
    const t = rayBox(oo, dd, box, 0);
    if (t === null || t < 0.05 || t > 300) continue;
    if (!best || t < best.t) {
      const local = { x: oo.x + dd.x * t, y: oo.y + dd.y * t, z: oo.z + dd.z * t };
      const face = nearestFace(box, local);
      best = {
        id,
        mod,
        face,
        thickness: effectiveThickness(mod, face, dd),
        point: { x: origin.x + dir.x * t, y: origin.y + dir.y * t, z: origin.z + dir.z * t },
        local,
        dirLocal: dd,
        t
      };
    }
  }
  return best;
}

// 世界射线 → 一次命中事件（给 hurtPlayer 用）
export function shotFromRay(origin, dir, pose, profile) {
  const hit = rayModule(origin, dir, pose, profile);
  if (!hit) return null;
  const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
  return {
    moduleId: hit.id,
    face: hit.face,
    thickness: Math.round(hit.thickness),
    point: hit.point,
    x: hit.point.x,
    y: hit.point.y,
    z: hit.point.z,
    dx: dir.x / len,
    dy: dir.y / len,
    dz: dir.z / len
  };
}