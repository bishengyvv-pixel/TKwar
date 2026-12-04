// characterization 快照的构造器：脚本生成基线与测试比对共用同一份逻辑。
// 重构期间这些数值必须保持不变（除非计划里明确写了要改）。
import { waveSpec, concurrentCap, spawnInterval } from "../../src/sim/waves/wave-plan.js";
import { UPGRADES, EMERGENCY, makePlayerStats, applyUpgrade, rollChoices } from "../../src/game/upgrades.js";
import { splashDamage, enemyScale } from "../../src/sim/combat/damage.js";
import { makeRng } from "../../src/core/rng.js";

// 波次规格：1–15 波（含 3 个 Boss 波）的完整清单 + 上限 + 间隔
export function waveSnapshots() {
  const waves = [];
  for (let n = 1; n <= 15; n++) waves.push(waveSpec(n, makeRng(1000 + n)));
  const caps = [];
  const intervals = [];
  for (let n = 1; n <= 15; n++) {
    caps.push(concurrentCap(n));
    intervals.push(spawnInterval(n));
  }
  return { waves, caps, intervals };
}

// 升级：每种升到满级后的 stats / levels / hp，以及固定种子下的三选一顺序
export function upgradeSnapshots() {
  const result = {};
  for (const def of [...UPGRADES, EMERGENCY]) {
    const player = { hp: 100, stats: makePlayerStats(), levels: {} };
    const times = def.max || 1;
    let applied = 0;
    for (let i = 0; i < times; i++) {
      if (applyUpgrade(player, def.id)) applied++;
    }
    result[def.id] = { applied, hp: player.hp, levels: { ...player.levels }, stats: { ...player.stats } };
  }
  const rolls = [];
  for (const seed of [1, 2, 3, 7, 11]) {
    rolls.push({ seed, ids: rollChoices({}, makeRng(seed)) });
  }
  return { result, rolls };
}

// 伤害：爆炸衰减的边界点 + 1–10 波的敌人倍率
export function damageSnapshots() {
  const splash = [0, 0.5, 1, 2.25, 4, 4.5, 4.6].map((d) => splashDamage(40, d, 4.5));
  const scales = [];
  for (let w = 1; w <= 10; w++) scales.push(enemyScale(w));
  return { splash, scales };
}
