// 主炮弹的推进与命中结算（纯逻辑：只依赖注入的 enemies / raycast / 伤害端口）。
import { CFG } from "../../config.js";
import { segmentCircleT } from "../../core/math.js";
import { splashDamage } from "../combat/damage.js";

// 推进一发炮弹一个时间步；返回是否命中与命中点
export function stepShell(s, dt, ctx) {
  const C = CFG.cannon;
  s.life -= dt;
  const ax = s.first ? s.px : s.x;
  const az = s.first ? s.pz : s.z;
  const step = C.speed * dt;
  const bx = s.x + s.dx * step;
  const bz = s.z + s.dz * step;

  let tBest = 2;
  let kind = null;
  let target = null;
  const enemies = ctx.enemies;
  for (let j = 0; j < enemies.length; j++) {
    const e = enemies[j];
    if (!e.alive) continue;
    const t = segmentCircleT(ax, az, bx, bz, e.x, e.z, e.r + C.radius);
    if (t >= 0 && t < tBest) {
      tBest = t;
      kind = "enemy";
      target = e;
    }
  }
  const wh = ctx.raycast(ax, az, bx, bz, C.radius);
  if (wh && wh.t < tBest) {
    tBest = wh.t;
    kind = wh.obstacle.kind;
    target = wh.obstacle;
  }

  const out = Math.hypot(bx, bz) > ctx.arenaRadius + 3;
  if (kind || s.life <= 0 || out) {
    const t = kind ? tBest : 1;
    return { impact: true, x: ax + (bx - ax) * t, z: az + (bz - az) * t, kind, target };
  }
  s.first = false;
  s.x = bx;
  s.z = bz;
  return { impact: false, x: bx, z: bz };
}

// 命中点结算：直接伤害 + 爆炸波及 + 击退 + 命中计数
export function shellImpact(s, ix, iz, kind, target, ctx) {
  const st = ctx.stats;
  const enemies = ctx.enemies;
  let hit = false;

  if (kind === "enemy") {
    ctx.damage(target, st.directDamage, { x: ix, z: iz, direct: true, source: "cannon" });
    hit = true;
  } else if (kind === "barrel") {
    ctx.damageProp(target);
    if (ctx.barrelBlast(target.x, target.z)) hit = true;
  } else if (kind === "cactus" || kind === "crate") {
    ctx.damageProp(target);
    ctx.sfx("break");
  }

  // 直接命中者只吃直接伤害，爆炸伤害只给波及的其他敌人
  for (let j = 0; j < enemies.length; j++) {
    const e = enemies[j];
    if (!e.alive) continue;
    const dx = e.x - ix;
    const dz = e.z - iz;
    const d = Math.hypot(dx, dz);
    if (e !== target) {
      const edge = Math.max(0, d - e.r);
      const dmg = splashDamage(st.splashDamage, edge, st.splashRadius);
      if (dmg > 0) {
        ctx.damage(e, dmg, { x: ix, z: iz, source: "cannon" });
        hit = true;
      }
    }
    if (d < st.splashRadius && d > 1e-3 && e.alive) {
      ctx.knockback(e, dx / d, dz / d, 6 * (1 - 0.7 * (d / st.splashRadius)));
    }
  }
  if (hit && !s.scored) ctx.noteHit();

  ctx.vfx.burst({ x: ix, y: 0, z: iz }, 1);
  const p = ctx.playerPos;
  const pd = Math.hypot(ix - p.x, iz - p.z);
  ctx.trauma(Math.max(0, 0.45 - pd * 0.012));
  ctx.sfx("explode");
  return hit;
}
