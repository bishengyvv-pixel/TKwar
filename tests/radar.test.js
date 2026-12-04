import test from "node:test";
import assert from "node:assert/strict";
import { RADAR_R, RADAR_RANGE, createRadarFrame, projectRadar } from "../src/ui/hud/radar.js";

const K = RADAR_R / RADAR_RANGE; // 76 / 60
const LIM = RADAR_R - 6;

function model(over = {}) {
  return {
    field: { x: 0, z: 0, heading: 0, yaw: 0 },
    enemies: [],
    pickups: [],
    ...over
  };
}

test("正前方的敌人在雷达上方（Y 为负）", () => {
  const f = projectRadar(model({ enemies: [{ type: "drone", alive: true, x: 0, z: 10 }] }));
  assert.equal(f.blipCount, 1);
  assert.ok(Math.abs(f.blips[0].x) < 1e-9);
  assert.ok(Math.abs(f.blips[0].y - -10 * K) < 1e-9);
  assert.equal(f.blips[0].far, false);
  assert.equal(f.blips[0].alpha, 1);
  assert.equal(f.blips[0].color, "#9be8f5");
});

test("超出范围的敌人被压到边缘并变暗", () => {
  const f = projectRadar(model({ enemies: [{ type: "buggy", alive: true, x: 100, z: 0 }] }));
  const b = f.blips[0];
  assert.equal(b.far, true);
  assert.ok(Math.abs(Math.hypot(b.x, b.y) - LIM) < 1e-9);
  assert.equal(b.alpha, 0.6);
  assert.equal(b.r, 2.6);
  assert.equal(b.color, "#ff9f1c");
});

test("Boss 的点更大，未知类型用默认色", () => {
  const f = projectRadar(model({
    enemies: [
      { type: "boss", alive: true, x: 5, z: 5 },
      { type: "unknown", alive: true, x: 1, z: 1 }
    ]
  }));
  assert.equal(f.blipCount, 2);
  assert.equal(f.blips[0].r, 6.5);
  assert.equal(f.blips[1].color, "#ff5a5a");
});

test("死掉的敌人不画，数量上限内正常", () => {
  const f = projectRadar(model({
    enemies: [
      { type: "drone", alive: false, x: 0, z: 5 },
      { type: "drone", alive: true, x: 0, z: 5 }
    ]
  }));
  assert.equal(f.blipCount, 1);
});

test("场地边界圆以玩家为中心", () => {
  const f = projectRadar(model({ field: { x: 10, z: -20, heading: 0, yaw: 0 } }));
  assert.ok(Math.abs(f.arena.x - 10 * K) < 1e-9);
  assert.ok(Math.abs(f.arena.y - -20 * K) < 1e-9);
  assert.ok(Math.abs(f.arena.r - 95 * K) < 1e-9);
});

test("车头箭头角度 = 镜头朝向 - 车体朝向", () => {
  const f = projectRadar(model({ field: { x: 0, z: 0, heading: 0.4, yaw: 1.1 } }));
  assert.ok(Math.abs(f.heading - 0.7) < 1e-9);
  assert.ok(Math.abs(f.yaw - 1.1) < 1e-9);
});

test("维修包：只在圈内且未消失时出现", () => {
  const f = projectRadar(model({
    pickups: [
      { on: true, x: 5, z: 0 },
      { on: false, x: 5, z: 0 },
      { on: true, x: 90, z: 0 }
    ]
  }));
  assert.equal(f.pickupCount, 1);
  assert.ok(Math.abs(f.pickups[0].x - -5 * K) < 1e-9);
});

test("复用投影结果对象", () => {
  const frame = createRadarFrame();
  assert.equal(projectRadar(model(), frame), frame);
});
