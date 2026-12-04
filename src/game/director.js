// 波次导演：波次规格（纯函数）与刷怪调度。
import { CFG } from "../config.js";

function fillQueue(budget, wave, rng, allowed) {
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
    const escorts = fillQueue(budget / 2, n, rng, ["drone", "buggy"]);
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

// 在玩家周围找一个合法出生点；12 次都失败时返回兜底点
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

// 运行时导演：按刷怪间隔与同屏上限把波次清单刷进场地。
export class Director {
  constructor(game, rng) {
    this.game = game;
    this.rng = rng;
    this.wave = 0;
    this.queue = [];
    this.delayed = null;
    this.timer = 0;
  }

  startWave(n) {
    this.wave = n;
    this.queue = waveSpec(n, this.rng).queue.slice();
    this.delayed = null;
    this.timer = 0;
  }

  // 未刷出 + 场上存活
  get remaining() {
    return this.queue.length + (this.delayed ? 1 : 0) + this.game.enemies.aliveCount;
  }

  update(dt) {
    if (this.delayed) {
      // 兜底出生点：延后 0.5 秒刷出
      this.delayed.t -= dt;
      if (this.delayed.t > 0) return;
      const d = this.delayed;
      this.delayed = null;
      this.game.enemies.spawn(d.type, d.x, d.z, this.wave);
      this.timer = spawnInterval(this.wave);
      return;
    }
    if (!this.queue.length) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    if (this.game.enemies.aliveCount >= concurrentCap(this.wave)) {
      this.timer = 0.1;
      return;
    }
    const type = this.queue[0];
    const pt = spawnPoint(this.game.player.pos, this.rng, this.game.world.alive);
    if (pt.fallback) {
      this.delayed = { type, x: pt.x, z: pt.z, t: CFG.director.fallbackDelay };
      return;
    }
    this.queue.shift();
    this.game.enemies.spawn(type, pt.x, pt.z, this.wave);
    this.timer = spawnInterval(this.wave);
  }

  reset() {
    this.wave = 0;
    this.queue = [];
    this.delayed = null;
    this.timer = 0;
  }
}
