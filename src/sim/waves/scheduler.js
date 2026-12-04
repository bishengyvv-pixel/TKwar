// 刷怪调度器：只负责"什么时候刷下一个、刷哪一个、刷在哪"的节奏与队列状态。
// 真正生成敌人由外部注入的 spawn 回调完成，因此这里可以脱离游戏对象单测。
import { CFG } from "../../config.js";
import { concurrentCap, spawnInterval } from "./wave-plan.js";

export class SpawnScheduler {
  constructor() {
    this.wave = 0;
    this.queue = [];
    this.delayed = null;
    this.timer = 0;
  }

  start(wave, queue) {
    this.wave = wave;
    this.queue = queue.slice();
    this.delayed = null;
    this.timer = 0;
  }

  reset() {
    this.wave = 0;
    this.queue = [];
    this.delayed = null;
    this.timer = 0;
  }

  // 还没刷出的数量（不含场上存活，存活由调用方另算）
  get pending() {
    return this.queue.length + (this.delayed ? 1 : 0);
  }

  // ctx: { aliveCount, pickPoint(): {x,z,fallback}, spawn(type,x,z) }
  update(dt, ctx) {
    if (this.delayed) {
      this.delayed.t -= dt;
      if (this.delayed.t > 0) return;
      const d = this.delayed;
      this.delayed = null;
      ctx.spawn(d.type, d.x, d.z);
      this.timer = spawnInterval(this.wave);
      return;
    }
    if (!this.queue.length) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    if (ctx.aliveCount >= concurrentCap(this.wave)) {
      this.timer = 0.1;
      return;
    }
    const type = this.queue[0];
    const pt = ctx.pickPoint();
    if (pt.fallback) {
      // 兜底出生点：先出队，延后 0.5s 再刷；否则这一只会被重复刷出
      this.queue.shift();
      this.delayed = { type, x: pt.x, z: pt.z, t: CFG.director.fallbackDelay };
      return;
    }
    this.queue.shift();
    ctx.spawn(type, pt.x, pt.z);
    this.timer = spawnInterval(this.wave);
  }
}
