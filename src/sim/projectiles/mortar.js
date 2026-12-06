// 迫击炮弹：按飞行时间倒计时，落到目标点后结算范围伤害。
import { splashDamage } from "../combat/damage.js";

// 推进一发迫击炮弹；返回 true 表示已落地（调用方从数组移除）
export function stepMortar(m, dt, ctx) {
  m.t += dt;
  if (m.t < m.flight) return false;
  const p = ctx.player;
  const d = Math.hypot(p.pos.x - m.tx, p.pos.z - m.tz);
  if (p.alive && d < m.r) {
    // 顶攻：命中点取车顶高度，穿深 60 能击穿 25mm 顶部装甲
    ctx.hurtPlayer(splashDamage(m.damage, d, m.r), m.tx, m.tz, {
      x: m.tx, y: 2.25, z: m.tz, dx: 0, dy: -1, dz: 0, kind: "he", pen: 60, source: "mortar"
    });
  }
  ctx.vfx.burst({ x: m.tx, y: 0, z: m.tz }, 1.1);
  ctx.trauma(Math.max(0, 0.35 - d * 0.012));
  ctx.sfx("explode");
  return true;
}
