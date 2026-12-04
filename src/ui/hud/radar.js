// 雷达投影：把世界坐标（相对玩家、未旋转）投影到雷达圆盘上的像素坐标。
// 纯几何计算，不碰 canvas；绘制在 widgets/radar.js 里做。
import { CFG } from "../../config.js";

export const RADAR_SIZE = 168;
export const RADAR_R = 76;
export const RADAR_RANGE = 60;

export const RADAR_COLORS = {
  drone: "#9be8f5",
  buggy: "#ff9f1c",
  kamikaze: "#ff4d3d",
  mortar: "#c77dff",
  boss: "#ff2d55"
};

const MAX_BLIPS = 32;
const MAX_PICKUPS = 8;

// 复用同一份投影结果，避免每帧分配
export function createRadarFrame() {
  const blips = [];
  for (let i = 0; i < MAX_BLIPS; i++) {
    blips.push({ x: 0, y: 0, r: 3.6, alpha: 1, far: false, color: "#ff5a5a" });
  }
  const pickups = [];
  for (let i = 0; i < MAX_PICKUPS; i++) pickups.push({ x: 0, y: 0 });
  return {
    scale: RADAR_R / RADAR_RANGE,
    blipCount: 0,
    blips,
    pickupCount: 0,
    pickups,
    arena: { x: 0, y: 0, r: 0 },
    heading: 0,
    yaw: 0
  };
}

export function projectRadar(model, out = createRadarFrame()) {
  const R = RADAR_R;
  const k = R / RADAR_RANGE;
  const lim = R - 6;
  const px = model.field.x;
  const pz = model.field.z;

  out.scale = k;
  out.yaw = model.field.yaw;
  out.heading = model.field.yaw - model.field.heading;
  out.arena.x = px * k;
  out.arena.y = pz * k;
  out.arena.r = CFG.arena.radius * k;

  out.blipCount = 0;
  const list = model.enemies;
  for (let i = 0; i < list.length && out.blipCount < MAX_BLIPS; i++) {
    const e = list[i];
    if (!e.alive) continue;
    let x = (px - e.x) * k;
    let y = (pz - e.z) * k;
    const d = Math.hypot(x, y);
    let far = false;
    if (d > lim) {
      x *= lim / d;
      y *= lim / d;
      far = true;
    }
    const b = out.blips[out.blipCount++];
    b.x = x;
    b.y = y;
    b.r = e.type === "boss" ? 6.5 : far ? 2.6 : 3.6;
    b.alpha = far ? 0.6 : 1;
    b.far = far;
    b.color = RADAR_COLORS[e.type] || "#ff5a5a";
  }

  out.pickupCount = 0;
  const items = model.pickups;
  for (let i = 0; i < items.length && out.pickupCount < MAX_PICKUPS; i++) {
    const it = items[i];
    if (!it.on) continue;
    const x = (px - it.x) * k;
    const y = (pz - it.z) * k;
    if (Math.hypot(x, y) > R - 6) continue;
    const p = out.pickups[out.pickupCount++];
    p.x = x;
    p.y = y;
  }
  return out;
}
