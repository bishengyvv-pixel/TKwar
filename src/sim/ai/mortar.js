// 迫击炮车：原地不动，炮管朝玩家，定时抛射到玩家脚下。
import { damp, rotateToward } from "../../core/math.js";

export function mortarBrain(e, dt, ctx) {
  const def = e.def;
  const p = ctx.player;
  e.aim = rotateToward(e.aim, Math.atan2(p.pos.x - e.x, p.pos.z - e.z), 3 * dt);
  e.recoil = damp(e.recoil, 0, 6, dt);
  e.fire -= dt;
  if (e.fire <= 0 && p.alive) {
    e.fire += def.fireInterval;
    ctx.fireMortar(
      { x: e.x, y: 2.6, z: e.z },
      p.pos.x, p.pos.z, def.flight, def.blastRadius, def.blastDamage * e.dmgMul
    );
    e.recoil = 1;
    ctx.sfx("mortar");
  }
}
