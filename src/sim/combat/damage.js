// 伤害公式。纯函数，不依赖 Three.js。
import { CFG } from "../../config.js";

// 爆炸伤害：中心为满值，边缘衰减到 splashEdge 倍，圈外为 0
export function splashDamage(base, dist, radius) {
  if (dist > radius) return 0;
  const edge = CFG.cannon.splashEdge;
  return base * (1 - (1 - edge) * (dist / radius));
}

// 普通敌人的波次倍率（Boss 不套用）
export function enemyScale(wave) {
  const S = CFG.scaling;
  return {
    hp: 1 + S.hpPerWave * (wave - 1),
    dmg: 1 + S.dmgPerWave * (wave - 1)
  };
}
