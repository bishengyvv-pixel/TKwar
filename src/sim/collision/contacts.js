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
          ctx.hurtPlayer(c.damage * e.dmgMul, e.x, e.z, { x: e.x, y: 1.4, z: e.z, dx: 0, dy: 0, dz: 0, kind: "ram", pen: 999, source: "boss" });
          if (d > 1e-3) player.knock((player.pos.x - e.x) / d, (player.pos.z - e.z) / d, c.knockback);
        }
        ctx.trauma(0.6);
      }
    }
  }
}

function kamikazeBlast(e, player, ctx) {
  if (player.alive) ctx.hurtPlayer(e.def.blastDamage * e.dmgMul, e.x, e.z, { x: e.x, y: 1.2, z: e.z, dx: 0, dy: -1, dz: 0, kind: "he", pen: 0, source: "kamikaze" });
  e.selfDestruct = true;
  ctx.kill(e, { depth: 0 });
}
