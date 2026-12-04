import test from "node:test";
import assert from "node:assert/strict";
import { SpawnScheduler } from "../src/sim/waves/scheduler.js";
import { CFG } from "../src/config.js";

function harness(queue, wave = 1) {
  const s = new SpawnScheduler();
  s.start(wave, queue);
  const spawned = [];
  const ctx = {
    aliveCount: 0,
    pickPoint: () => ({ x: 1, z: 2, fallback: false }),
    spawn: (type, x, z) => spawned.push({ type, x, z })
  };
  return { s, spawned, ctx };
}

test("正常刷怪遵守间隔，且每次只出一只", () => {
  const { s, spawned, ctx } = harness(["drone", "drone", "drone"]);
  s.update(1, ctx);
  assert.equal(spawned.length, 1);
  assert.equal(s.queue.length, 2);
  s.update(0.1, ctx);
  assert.equal(spawned.length, 1, "间隔未到不应再刷");
  s.update(CFG.director.intervalBase, ctx);
  assert.equal(spawned.length, 2);
});

test("同屏上限会推迟刷怪而不是丢队列", () => {
  const { s, spawned, ctx } = harness(["drone", "drone"]);
  ctx.aliveCount = CFG.director.capMax;
  s.update(1, ctx);
  assert.equal(spawned.length, 0);
  assert.equal(s.queue.length, 2);
  assert.equal(s.timer, 0.1);
});

test("兜底出生点：先出队，延后刷出，不会重复", () => {
  const { s, spawned, ctx } = harness(["drone", "drone"]);
  ctx.pickPoint = () => ({ x: 5, z: 6, fallback: true });
  s.update(1, ctx);
  assert.equal(s.delayed !== null, true);
  assert.equal(s.queue.length, 1, "兜底时队列必须前进");
  assert.equal(s.pending, 2, "队列 1 + 兜底中 1");
  assert.equal(spawned.length, 0);

  s.update(CFG.director.fallbackDelay + 0.01, ctx);
  assert.equal(spawned.length, 1, "兜底只补刷一只");
  assert.equal(spawned[0].x, 5);
  assert.equal(spawned[0].z, 6);
  assert.equal(s.delayed, null);

  // 继续把剩下的刷完：总数应等于原队列长度，一只不多一只不少
  for (let i = 0; i < 10; i++) s.update(2, ctx);
  assert.equal(spawned.length, 2);
  assert.equal(s.pending, 0);
});

test("reset 清空全部状态", () => {
  const { s, ctx } = harness(["drone"]);
  s.update(1, ctx);
  s.reset();
  assert.equal(s.wave, 0);
  assert.equal(s.queue.length, 0);
  assert.equal(s.delayed, null);
  assert.equal(s.pending, 0);
});
