// 油桶爆炸：范围伤害、击退、对玩家伤害与连锁引爆（纯逻辑）。
import { CFG } from "../../config.js";
import { splashDamage } from "../combat/damage.js";

// 返回是否真的波及到了敌人（主炮命中判定要用）
export function barrelBlast(x, z, ctx) {
  const A = CFG.arena;
  const enemies = ctx.enemies;
  let hit = false;
  for (let j = 0; j < enemies.length; j++) {
    const e = enemies[j];
    if (!e.alive) continue;
    const dx = e.x - x;
    const dz = e.z - z;
    const d = Math.hypot(dx, dz);
    const dmg = splashDamage(A.barrelDamage, Math.max(0, d - e.r), A.barrelBlastRadius);
    if (dmg > 0) {
      ctx.damage(e, dmg, { x, z, source: "barrel" });
      hit = true;
    }
    if (d < A.barrelBlastRadius && d > 1e-3 && e.alive) ctx.knockback(e, dx / d, dz / d, 8);
  }
  const p = ctx.playerPos;
  const pd = Math.hypot(p.x - x, p.z - z);
  if (pd < A.barrelBlastRadius) {
    ctx.hurtPlayer(splashDamage(A.barrelPlayerDamage, pd, A.barrelBlastRadius), x, z, {
      x, y: 1.2, z, dx: 0, dy: -1, dz: 0, kind: "he", pen: 0, source: "barrel"
    });
    if (pd > 1e-3) ctx.knockPlayer((p.x - x) / pd, (p.z - z) / pd, 5);
  }
  // 连锁引爆附近的油桶（延后 0.16 秒，避免同一帧递归）
  for (const o of ctx.props) {
    if (o.kind === "barrel" && Math.hypot(o.x - x, o.z - z) < 4) ctx.queueBarrel(o, 0.16);
  }
  ctx.vfx.burst({ x, y: 0.5, z }, 1.6);
  ctx.trauma(Math.max(0.1, 0.6 - pd * 0.012));
  ctx.sfx("explodeBig");
  return hit;
}
