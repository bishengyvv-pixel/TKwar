// 敌人死亡结算：得分、吸血、掉落、连锁爆炸与 Boss 的多段爆炸。
// 表现（特效/音效/震屏/移出场景）通过 ctx 注入。
import { CFG } from "../../config.js";

export const CHAINABLE = { drone: true, buggy: true, mortar: true };

export function killEnemy(e, opts, ctx) {
  if (!e.alive) return;
  const player = ctx.player;
  const st = player.stats;
  const boss = e.type === "boss";
  e.alive = false;
  ctx.markDead();
  ctx.removeModel(e.model);
  if (boss) e.boss.phase = "dead";
  ctx.vfx.burst({ x: e.x, y: e.y, z: e.z }, boss ? 3 : Math.max(0.8, e.r * 0.95));
  ctx.trauma(boss ? 0.9 : 0.25);
  ctx.sfx(boss ? "explodeBig" : "explode");

  if (!e.selfDestruct) {
    const before = ctx.score.value;
    ctx.score.addKill(boss ? e.def.score * e.tier : e.def.score);
    ctx.vfx.floatText({ x: e.x, y: e.y + 0.8, z: e.z }, "+" + (ctx.score.value - before), "score");
    // 战地回收：击杀回血
    if (st.killHeal > 0 && player.alive) {
      const h = player.heal(st.killHeal);
      if (h > 0) ctx.vfx.floatText({ x: player.pos.x, y: 1, z: player.pos.z }, "+" + Math.round(h), "heal");
    }
    if (ctx.pickups) ctx.pickups.dropFrom(e);
  }

  if (boss) {
    // Boss 分四段递延爆炸
    for (let k = 0; k < 4; k++) {
      ctx.defer(0.16 * (k + 1), () => {
        ctx.vfx.burst({ x: e.x + (Math.random() - 0.5) * 6, y: 1.5, z: e.z + (Math.random() - 0.5) * 6 }, 1.6);
        ctx.sfx("explode");
      });
    }
    return;
  }
  if (e.type === "kamikaze") {
    // 自爆车被击毁：对周围敌人 40
    ctx.blast(e.x, e.z, e.def.blastRadius, e.def.deathBlastDamage, 0, e);
  } else if (st.chainLevel > 0 && CHAINABLE[e.type] && (opts.depth || 0) < CFG.upgrades.chainMaxDepth) {
    ctx.vfx.burst({ x: e.x, y: e.y, z: e.z }, 0.9);
    ctx.blast(e.x, e.z, st.chainRadius, st.chainDamage, opts.depth || 0, e);
  }
}
