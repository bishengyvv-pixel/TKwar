// Boss 控制器：召唤计时（独立于招式）+ 招式阶段推进 + 转向。
import { CFG } from "../../../config.js";
import { clampToArena, rotateToward } from "../../../core/math.js";
import { enterPhase, updatePhase } from "./phases.js";

// 召唤无人机：围绕自身一圈，贴在出生环内
export function summon(e, ctx) {
  const n = e.def.summon.count;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + e.age;
    let x = e.x + Math.cos(a) * (e.r + 3);
    let z = e.z + Math.sin(a) * (e.r + 3);
    const r = Math.hypot(x, z);
    if (r > CFG.director.spawnRadius) {
      x *= CFG.director.spawnRadius / r;
      z *= CFG.director.spawnRadius / r;
    }
    ctx.spawn("drone", x, z, e.wave);
    ctx.vfx.burst({ x, y: 1.6, z }, 0.6);
  }
  ctx.sfx("summon");
}

export function bossBrain(e, dt, ctx) {
  const def = e.def;
  const b = e.boss;
  const p = ctx.player;
  const dx = p.pos.x - e.x;
  const dz = p.pos.z - e.z;
  const dist = Math.hypot(dx, dz) || 1;
  b.t += dt;

  // 召唤无人机：独立触发，不打断招式
  if (!b.summoned && e.hp < e.maxHp * def.summon.below) {
    b.summoned = true;
    b.summon = def.summon.interval;
    summon(e, ctx);
  } else if (b.summoned) {
    b.summon -= dt;
    if (b.summon <= 0) {
      b.summon = def.summon.interval;
      summon(e, ctx);
    }
  }

  const moving = updatePhase(e, dt, ctx, dx, dz, dist);
  clampToArena(e, e.r, CFG.arena.radius);

  e.aim = rotateToward(e.aim, Math.atan2(dx, dz), 2.5 * dt);
  if (b.phase === "charge" || b.phase === "warn") e.heading = rotateToward(e.heading, Math.atan2(b.dx, b.dz), 5 * dt);
  else if (moving && Math.hypot(e.vx, e.vz) > 0.5) e.heading = rotateToward(e.heading, Math.atan2(e.vx, e.vz), 1.5 * dt);
  else e.heading = rotateToward(e.heading, Math.atan2(dx, dz), 1.2 * dt);
}

export { enterPhase };
