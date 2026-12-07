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
  // 模型不销毁：留在原地变成黑灰残骸并燃烧（表现层 WreckView 负责）
  ctx.wreck(e);
  if (boss) e.boss.phase = "dead";
  ctx.trauma(boss ? 0.9 : 0.25);
  // 普通击杀用"金属崩裂"的短声，不能借爆炸声——否则机枪连杀会被听成开炮
  ctx.sfx(boss ? "explodeBig" : e.selfDestruct ? "explode" : "kill");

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

  if (boss) return;
  if (e.type === "kamikaze") {
    // 自爆车被击毁：对周围敌人 40
    ctx.blast(e.x, e.z, e.def.blastRadius, e.def.deathBlastDamage, 0, e);
  } else if (st.chainLevel > 0 && CHAINABLE[e.type] && (opts.depth || 0) < CFG.upgrades.chainMaxDepth) {
    ctx.blast(e.x, e.z, st.chainRadius, st.chainDamage, opts.depth || 0, e);
  }
}
