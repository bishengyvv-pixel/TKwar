// 敌人受伤、击退与范围爆炸。伤害数字/音效通过 ctx 注入。
import { splashDamage } from "./damage.js";

export function damage(e, amount, opts, ctx) {
  if (!e.alive) return false;
  e.hp -= amount;
  e.flash = 0.09;
  ctx.vfx.floatText({ x: e.x, y: e.y, z: e.z }, String(Math.round(amount)), amount >= 40 ? "big" : "dmg");
  ctx.sfx("hit");
  if (e.hp <= 0) {
    ctx.kill(e, opts);
    return true;
  }
  return false;
}

export function knockback(e, dx, dz, impulse) {
  if (!e.alive) return;
  const k = e.type === "boss" ? 0.1 : e.type === "mortar" ? 0 : 1;
  e.kx += dx * impulse * k;
  e.kz += dz * impulse * k;
}

// 范围爆炸，只伤敌人
export function blast(list, x, z, radius, amount, depth, exclude, ctx) {
  const snapshot = list.slice();
  for (let i = 0; i < snapshot.length; i++) {
    const e = snapshot[i];
    if (!e.alive || e === exclude) continue;
    const d = Math.hypot(e.x - x, e.z - z);
    const dmg = splashDamage(amount, Math.max(0, d - e.r), radius);
    if (dmg > 0) ctx.damage(e, dmg, { x, z, depth: depth + 1, source: "blast" });
  }
}
