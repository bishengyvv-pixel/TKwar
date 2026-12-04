// 接触判定（在碰撞分离之前）：自爆车贴脸、Boss 冲撞命中。
// 纯逻辑；伤害与死亡通过 ctx 注入。
export function contacts(list, player, ctx) {
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!e.alive) continue;
    const d = Math.hypot(e.x - player.pos.x, e.z - player.pos.z);
    if (e.type === "kamikaze") {
      if (d < e.r + player.radius + e.def.contactMargin) kamikazeBlast(e, player, ctx);
    } else if (e.type === "boss" && e.boss.phase === "charge" && !e.boss.hit) {
      const c = e.def.charge;
      if (d < e.r + player.radius + c.margin) {
        e.boss.hit = true;
        if (player.alive) {
          ctx.hurtPlayer(c.damage * e.dmgMul, e.x, e.z);
          if (d > 1e-3) player.knock((player.pos.x - e.x) / d, (player.pos.z - e.z) / d, c.knockback);
        }
        ctx.trauma(0.6);
      }
    }
  }
}

function kamikazeBlast(e, player, ctx) {
  if (player.alive) ctx.hurtPlayer(e.def.blastDamage * e.dmgMul, e.x, e.z);
  e.selfDestruct = true;
  ctx.kill(e, { depth: 0 });
}
