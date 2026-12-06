import test from "node:test";
import assert from "node:assert/strict";
import { waveSpec, concurrentCap, spawnInterval } from "../src/sim/waves/wave-plan.js";
import { spawnPoint } from "../src/sim/waves/spawn-point.js";
import { makeRng } from "../src/core/rng.js";
import { CFG } from "../src/config.js";

test("同种子同结果", () => {
  assert.deepEqual(waveSpec(7, makeRng(11)), waveSpec(7, makeRng(11)));
});

test("第 1 波只有无人机且不超过预算", () => {
  const spec = waveSpec(1, makeRng(2));
  assert.ok(spec.queue.length > 0);
  assert.ok(spec.queue.every((t) => t === "drone"));
  const cost = spec.queue.reduce((s, t) => s + CFG.enemies[t].cost, 0);
  assert.ok(cost <= CFG.director.budgetBase + CFG.director.budgetPerWave);
});

test("解锁顺序", () => {
  assert.ok(!waveSpec(1, makeRng(1)).queue.includes("buggy"));
  assert.ok(waveSpec(20, makeRng(1)).queue.some((t) => t !== "drone"));
});

test("每 5 波一个 Boss", () => {
  const spec = waveSpec(5, makeRng(3));
  assert.equal(spec.bossTier, 1);
  assert.equal(spec.queue.filter((t) => t === "boss").length, 1);
  assert.equal(waveSpec(10, makeRng(3)).bossTier, 2);
  assert.equal(waveSpec(6, makeRng(3)).bossTier, null);
});

test("同屏上限与刷怪间隔", () => {
  const D = CFG.director;
  assert.equal(concurrentCap(1), Math.floor(D.capBase + D.capPerWave));
  assert.equal(concurrentCap(100), D.capMax);
  assert.ok(Math.abs(spawnInterval(1) - (D.intervalBase - D.intervalPerWave)) < 1e-9);
  assert.equal(spawnInterval(100), D.intervalMin);
});

test("出生点满足距离、场地范围与障碍约束", () => {
  const obstacles = [{ x: 60, z: 0, r: 6 }];
  for (let i = 0; i < 50; i++) {
    const p = spawnPoint({ x: 0, z: 0 }, makeRng(100 + i), obstacles);
    assert.equal(p.fallback, false);
    const d = Math.hypot(p.x, p.z);
    assert.ok(d >= 48 - 1e-6 && d <= 62 + 1e-6);
    assert.ok(Math.hypot(p.x - 60, p.z) > 6 + 2);
  }
});

test("12 次失败后走兜底", () => {
  const p = spawnPoint({ x: 0, z: 0 }, { range: (lo) => lo }, [{ x: 48, z: 0, r: 6 }]);
  assert.equal(p.fallback, true);
  assert.ok(Math.hypot(p.x, p.z) <= 90 + 1e-6);
});
