import test from "node:test";
import assert from "node:assert/strict";
import { angleDelta, rotateToward, segmentCircleHit, resolveCircles, clampToArena } from "../src/core/math.js";

test("angleDelta 走最短弧", () => {
  assert.ok(Math.abs(angleDelta(0.1, 6.2) - (-0.18318530717958623)) < 1e-9);
  assert.ok(Math.abs(angleDelta(6.2, 0.1) - 0.18318530717958623) < 1e-9);
});

test("rotateToward 不越过目标", () => {
  assert.equal(rotateToward(0, 1, 0.2), 0.2);
  assert.equal(rotateToward(0, 1, 2), 1);
  assert.ok(Math.abs(rotateToward(6.2, 0.1, 0.05) - (6.25 - Math.PI * 2)) < 1e-9);
});

test("segmentCircleHit：扫掠能命中被一步跨过的小圆", () => {
  assert.equal(segmentCircleHit(0, 0, 2.83, 0, 1.415, 0, 1.2), true);
  assert.equal(segmentCircleHit(0, 0, 2.83, 0, 1.415, 3, 1.2), false);
  assert.equal(segmentCircleHit(-5, 0, -4, 0, 0, 0, 1), false);
});

test("resolveCircles 把圆推出障碍", () => {
  const pos = { x: 0.5, z: 0 };
  resolveCircles(pos, 1, [{ x: 0, z: 0, r: 2 }]);
  assert.ok(Math.abs(Math.hypot(pos.x, pos.z) - 3) < 1e-6);
});

test("clampToArena 夹在场地内", () => {
  const pos = { x: 100, z: 0 };
  clampToArena(pos, 1.7, 95);
  assert.ok(Math.abs(pos.x - 93.3) < 1e-6);
});
