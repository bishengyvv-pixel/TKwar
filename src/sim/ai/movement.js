// 地面敌人的移动：朝目标点前进、击退、脱困绕行与传送救援。
// 纯逻辑，不依赖 three / DOM；世界与玩家通过 ctx 注入。
import { CFG } from "../../config.js";
import { damp } from "../../core/math.js";

// 朝 (tx, tz) 移动一帧；带击退速度与卡住检测。返回本帧实际位移。
export function moveToward(e, tx, tz, speed, dt, accel, ctx) {
  const p = ctx.player.pos;
  const dx = tx - e.x;
  const dz = tz - e.z;
  const d = Math.hypot(dx, dz);
  let vx = 0;
  let vz = 0;
  if (d > 0.05 && speed > 0) {
    vx = (dx / d) * speed;
    vz = (dz / d) * speed;
  }
  if (e.detour > 0 && speed > 0) {
    // 沿切线绕行
    const px = e.x - p.x;
    const pz = e.z - p.z;
    const pl = Math.hypot(px, pz) || 1;
    vx = (-pz / pl) * e.detourDir * speed;
    vz = (px / pl) * e.detourDir * speed;
  }
  e.vx = damp(e.vx, vx, accel, dt);
  e.vz = damp(e.vz, vz, accel, dt);
  const ox = e.x;
  const oz = e.z;
  e.x += (e.vx + e.kx) * dt;
  e.z += (e.vz + e.kz) * dt;
  const k = Math.exp(-5 * dt);
  e.kx *= k;
  e.kz *= k;
  const moved = Math.hypot(e.x - ox, e.z - oz);
  if (speed > 0) {
    // 连续 1.5 秒位移不足预期 20%：先切线绕行 1 秒，仍不行则传送
    if (moved < speed * dt * 0.2) e.stuck += dt;
    else e.stuck = Math.max(0, e.stuck - dt * 2);
    if (e.detour > 0) {
      e.detour -= dt;
      if (e.detour <= 0 && e.stuck >= 1.5) {
        rescue(e, ctx);
        e.stuck = 0;
      }
    } else if (e.stuck >= 1.5) {
      e.detour = 1;
      e.detourDir = Math.random() < 0.5 ? 1 : -1;
    }
  }
  return moved;
}

// 传送到出生环上离它最近的合法点
export function rescue(e, ctx) {
  const world = ctx.world;
  const p = ctx.player.pos;
  const base = Math.atan2(e.z - p.z, e.x - p.x);
  for (let i = 0; i < 13; i++) {
    const a = base + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.3;
    let x = p.x + Math.cos(a) * 55;
    let z = p.z + Math.sin(a) * 55;
    const r = Math.hypot(x, z);
    if (r > CFG.director.spawnRadius) {
      x *= CFG.director.spawnRadius / r;
      z *= CFG.director.spawnRadius / r;
    }
    let ok = true;
    for (const o of world.alive) {
      if (Math.hypot(x - o.x, z - o.z) < o.r + e.r + 1) {
        ok = false;
        break;
      }
    }
    if (ok) {
      e.x = x;
      e.z = z;
      return;
    }
  }
}

// 绕玩家转圈：目标点沿半径 orbitR 的圆周前进
export function orbit(e, dt, speed, ctx) {
  const p = ctx.player.pos;
  const dx = e.x - p.x;
  const dz = e.z - p.z;
  const dist = Math.hypot(dx, dz) || 1;
  const ang = Math.atan2(dz, dx) + e.orbitDir * (speed / Math.max(dist, 8)) * dt;
  moveToward(e, p.x + Math.cos(ang) * e.orbitR, p.z + Math.sin(ang) * e.orbitR, speed, dt, 6, ctx);
}

// 朝玩家打一发子弹（枪口高度由各兵种给）
export function shootAt(e, y, speed, damage, ctx) {
  const p = ctx.player;
  // 越野车的 AP 能击穿履带/后部，无人机机枪只能磨结构（15 号文档 §4.3）
  const ap = e.type === "buggy";
  ctx.fireBullet(
    { x: e.x, y, z: e.z },
    { x: p.pos.x, y: 1.2, z: p.pos.z },
    speed, damage, 0, ap ? "ap" : "mg", ap ? 45 : 10, e.type
  );
  ctx.sfx("enemyShot");
}
