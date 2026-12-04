// 无人机：绕着玩家转圈，定时朝玩家点射。
import { rotateToward } from "../../core/math.js";
import { orbit, shootAt } from "./movement.js";

export function droneBrain(e, dt, ctx) {
  const def = e.def;
  orbit(e, dt, def.speed, ctx);
  const p = ctx.player;
  e.aim = rotateToward(e.aim, Math.atan2(p.pos.x - e.x, p.pos.z - e.z), 5 * dt);
  e.fire -= dt;
  if (e.fire <= 0 && p.alive) {
    e.fire += def.fireInterval;
    shootAt(e, def.height, def.bulletSpeed, def.bulletDamage * e.dmgMul, ctx);
  }
}
