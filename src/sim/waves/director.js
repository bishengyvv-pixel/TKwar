// 波次导演：把"波次规格"（纯逻辑）与"刷怪调度"接到运行时对象上。
// 依赖注入的 game 只需要暴露 player.pos / world.alive / enemies.{aliveCount,spawn}。
import { waveSpec } from "./wave-plan.js";
import { spawnPoint } from "./spawn-point.js";
import { SpawnScheduler } from "./scheduler.js";

export class Director {
  constructor(game, rng) {
    this.enemies = game.enemies;
    this.player = game.player;
    this.world = game.world;
    this.rng = rng;
    this.wave = 0;
    this.scheduler = new SpawnScheduler();
  }

  get queue() {
    return this.scheduler.queue;
  }

  get delayed() {
    return this.scheduler.delayed;
  }

  // 未刷出 + 兜底中 + 场上存活
  get remaining() {
    return this.scheduler.pending + this.enemies.aliveCount;
  }

  startWave(n) {
    this.wave = n;
    this.scheduler.start(n, waveSpec(n, this.rng).queue);
  }

  update(dt) {
    this.scheduler.update(dt, {
      aliveCount: this.enemies.aliveCount,
      pickPoint: () => spawnPoint(this.player.pos, this.rng, this.world.alive),
      spawn: (type, x, z) => this.enemies.spawn(type, x, z, this.wave)
    });
  }

  reset() {
    this.wave = 0;
    this.scheduler.reset();
  }
}
