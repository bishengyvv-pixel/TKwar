// 直线子弹的推进与命中（岩石阻挡、打玩家、落地爆炸弹）。
import { segmentCircleT } from "../../core/math.js";
import { splashDamage } from "../combat/damage.js";

// 推进一颗子弹；返回 true 表示本帧结束（调用方从数组移除）
export function stepBullet(b, dt, ctx) {
  const p = ctx.player;
  b.life -= dt;
  const nx = b.x + b.vx * dt;
  const ny = b.y + b.vy * dt;
  const nz = b.z + b.vz * dt;
  let done = b.life <= 0;
  let at = null;
  let hitPlayer = false;

  // 岩石阻挡
  const wh = ctx.raycastRocks(b.x, b.z, nx, nz);
  if (wh) {
    at = { x: b.x + (nx - b.x) * wh.t, y: b.y + (ny - b.y) * wh.t, z: b.z + (nz - b.z) * wh.t };
    done = true;
  } else if (p.alive) {
    // 水平距离小于玩家半径且高度低于 2.5
    const t = segmentCircleT(b.x, b.z, nx, nz, p.pos.x, p.pos.z, p.radius);
    if (t >= 0 && b.y + (ny - b.y) * t < 2.5) {
      at = { x: b.x + (nx - b.x) * t, y: b.y + (ny - b.y) * t, z: b.z + (nz - b.z) * t };
      done = true;
      hitPlayer = true;
    }
  }
  if (!done && ny <= 0.05) {
    at = { x: nx, y: 0.05, z: nz };
    done = true;
  }
  if (done) {
    if (at) {
      if (b.blast > 0) {
        const d = Math.hypot(p.pos.x - at.x, p.pos.z - at.z);
        if (p.alive && d < b.blast) {
          ctx.hurtPlayer(splashDamage(b.damage, d, b.blast), at.x, at.z, {
            x: at.x, y: at.y, z: at.z, kind: "he", pen: 60, source: b.source || "boss"
          });
        }
        ctx.vfx.burst({ x: at.x, y: 0, z: at.z }, 0.9);
        ctx.sfx("explode");
      } else {
        // 普通子弹：命中玩家造成伤害，打在岩石或地面上只溅火花
        if (hitPlayer) {
          ctx.hurtPlayer(b.damage, at.x, at.z, {
            x: at.x, y: at.y, z: at.z,
            dx: b.vx, dy: b.vy, dz: b.vz,
            kind: b.kind || "mg", pen: b.pen || 10, source: b.source || "enemy"
          });
        }
        ctx.vfx.hitSpark(at, ctx.tracerColor);
      }
    }
    return true;
  }
  b.x = nx;
  b.y = ny;
  b.z = nz;
  return false;
}
