// 圆形碰撞分离：敌人之间按权重推开，敌人与玩家之间按兵种豁免。
// 纯逻辑，只读写实体的 x/z 与 player.pos，最后交给 world.resolve 收尾。
export function separate(list, player, world) {
  const heavy = (e) => e.type === "boss" || e.type === "mortar";
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (!a.alive || a.type === "drone") continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (!b.alive || b.type === "drone") continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const min = a.r + b.r;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2) || 0.001;
      const push = min - d;
      const wa = heavy(a) ? 0 : 1;
      const wb = heavy(b) ? 0 : 1;
      if (wa + wb === 0) continue;
      const nx = dx / d;
      const nz = dz / d;
      a.x -= nx * push * (wa / (wa + wb));
      a.z -= nz * push * (wa / (wa + wb));
      b.x += nx * push * (wb / (wa + wb));
      b.z += nz * push * (wb / (wa + wb));
    }
  }
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!e.alive) continue;
    // 自爆车要贴着玩家爆炸，Boss 冲撞要能撞上，都不参与分离
    const exempt = e.type === "drone" || e.type === "kamikaze" || (e.type === "boss" && e.boss.phase === "charge");
    if (!exempt) {
      const dx = e.x - player.pos.x;
      const dz = e.z - player.pos.z;
      const min = e.r + player.radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min) {
        const d = Math.sqrt(d2) || 0.001;
        const push = min - d;
        if (e.type === "boss") {
          // Boss 推不动：把玩家挤开
          player.pos.x -= (dx / d) * push;
          player.pos.z -= (dz / d) * push;
          world.resolve(player.pos, player.radius);
        } else {
          e.x += (dx / d) * push;
          e.z += (dz / d) * push;
        }
      }
    }
    world.resolve(e, e.r);
  }
}
