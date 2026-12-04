// 越野车：绕圈行驶，车头朝速度方向，定时打出两连发。
import { rotateToward } from "../../core/math.js";
import { orbit, shootAt } from "./movement.js";

export function buggyBrain(e, dt, ctx) {
  const def = e.def;
  const p = ctx.player;
  orbit(e, dt, def.speed, ctx);
  e.aim = rotateToward(e.aim, Math.atan2(p.pos.x - e.x, p.pos.z - e.z), 6 * dt);
  if (Math.hypot(e.vx, e.vz) > 1) e.heading = rotateToward(e.heading, Math.atan2(e.vx, e.vz), 6 * dt);
  e.fire -= dt;
  if (e.burst > 0) {
    e.burstTimer -= dt;
    if (e.burstTimer <= 0) {
      e.burst--;
      e.burstTimer = def.burstGap;
      if (p.alive) shootAt(e, 1.38, def.bulletSpeed, def.bulletDamage * e.dmgMul, ctx);
    }
  } else if (e.fire <= 0 && p.alive) {
    e.fire += def.fireInterval;
    e.burst = def.burst;
    e.burstTimer = 0;
  }
}
