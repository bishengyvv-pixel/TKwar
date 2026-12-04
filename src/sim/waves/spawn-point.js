// 出生点选择：在玩家周围找不与障碍重叠的合法点；12 次都失败时返回兜底点。
// 纯函数（只读障碍列表），不依赖 Three.js。
import { CFG } from "../../config.js";

export function spawnPoint(player, rng, obstacles) {
  const D = CFG.director;
  let x = 0;
  let z = 0;
  for (let i = 0; i < D.spawnRetries; i++) {
    const a = rng.range(0, Math.PI * 2);
    const d = rng.range(D.spawnMin, D.spawnMax);
    x = player.x + Math.cos(a) * d;
    z = player.z + Math.sin(a) * d;
    const r = Math.hypot(x, z);
    if (r > D.spawnRadius) {
      const k = D.spawnRadius / r;
      x *= k;
      z *= k;
    }
    let ok = true;
    for (let j = 0; j < obstacles.length; j++) {
      const o = obstacles[j];
      if (Math.hypot(x - o.x, z - o.z) <= o.r + D.spawnMargin) {
        ok = false;
        break;
      }
    }
    if (ok) return { x, z, fallback: false };
  }
  return { x, z, fallback: true };
}
