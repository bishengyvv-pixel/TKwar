// 自爆车：直线冲向玩家，接触即爆（爆炸结算在 EnemyManager._contacts）。
import { rotateToward } from "../../core/math.js";
import { moveToward } from "./movement.js";

export function kamikazeBrain(e, dt, ctx) {
  const p = ctx.player;
  moveToward(e, p.pos.x, p.pos.z, e.def.speed, dt, 8, ctx);
  if (Math.hypot(e.vx, e.vz) > 0.5) e.heading = rotateToward(e.heading, Math.atan2(e.vx, e.vz), 8 * dt);
}
