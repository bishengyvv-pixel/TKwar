// 波次规格：纯函数，给定波次与随机源就能算出整波敌人清单。
// 不依赖 Three.js / DOM，可直接在 node 里测试。
import { CFG } from "../../config.js";

// 按预算随机填满队列；allowed 为空表示不限制类型
export function fillQueue(budget, wave, rng, allowed) {
  const types = Object.entries(CFG.enemies).filter(
    ([id, e]) => id !== "boss" && wave >= e.unlock && (!allowed || allowed.includes(id))
  );
  const queue = [];
  let left = budget;
  let guard = 0;
  while (left >= 1 && guard++ < 500) {
    const affordable = types.filter(([, e]) => e.cost <= left);
    if (!affordable.length) break;
    const weights = affordable.map(([, e]) => e.weight + (e.weightPerWave || 0) * wave);
    const total = weights.reduce((a, b) => a + b, 0);
    let r = rng.next() * total;
    let chosen = affordable[affordable.length - 1];
    for (let i = 0; i < affordable.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        chosen = affordable[i];
        break;
      }
    }
    queue.push(chosen[0]);
    left -= chosen[1].cost;
  }
  if (!queue.length) queue.push("drone");
  return queue;
}

// 第 n 波的敌人清单。bossTier 为 null 表示普通波。
export function waveSpec(n, rng) {
  const D = CFG.director;
  const budget = D.budgetBase + D.budgetPerWave * n;
  if (n % 5 === 0) {
    const escorts = fillQueue(budget * (D.bossEscort || 0.5), n, rng, ["drone", "buggy"]);
    return { wave: n, bossTier: n / 5, queue: ["boss", ...escorts] };
  }
  return { wave: n, bossTier: null, queue: fillQueue(budget, n, rng, null) };
}

export function concurrentCap(n) {
  const D = CFG.director;
  return Math.floor(Math.min(D.capBase + D.capPerWave * n, D.capMax));
}

export function spawnInterval(n) {
  const D = CFG.director;
  return Math.max(D.intervalMin, D.intervalBase - D.intervalPerWave * n);
}
