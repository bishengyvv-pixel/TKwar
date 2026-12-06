import test from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../src/config.js";
import { Drive } from "../src/sim/player/drive.js";

const P = CFG.player;
const stats = { traverseMul: 1 };

// 假相机：屏幕中心射线固定打向 (12, y, 0)
function cameraAt(y) {
  return {
    screenAim(ndcX, ndcY, out) {
      out.x = 12;
      out.y = y;
      out.z = 0;
      return out;
    }
  };
}

test("抬头瞄准：俯仰按 elevRate 限速上升，最终钳在 elevMax", () => {
  const d = new Drive();
  const cam = cameraAt(40);
  const dt = 1 / 60;
  d.aimTurret(dt, cam, 0, 0, stats);
  assert.ok(Math.abs(d.gunPitch - P.elevRate * dt) < 1e-9, "第一帧只走一个限速步长");
  for (let i = 0; i < 200; i++) d.aimTurret(dt, cam, 0, 0, stats);
  assert.equal(d.gunPitch, P.elevMax);
});

test("压低瞄准：俯仰钳在 elevMin", () => {
  const d = new Drive();
  for (let i = 0; i < 400; i++) d.aimTurret(1 / 60, cameraAt(-50), 0, 0, stats);
  assert.equal(d.gunPitch, P.elevMin);
});

test("贴脸（水平距离 < 3）：俯仰回 0，避免 atan2 抽搐", () => {
  const d = new Drive();
  d.gunPitch = 0.3;
  const cam = {
    screenAim(ndcX, ndcY, out) {
      out.x = 1.5;
      out.y = 10;
      out.z = 0;
      return out;
    }
  };
  for (let i = 0; i < 300; i++) d.aimTurret(1 / 60, cam, 0, 0, stats);
  assert.equal(d.gunPitch, 0);
});

test("瞄准点高度参与俯仰：平视地面点时为微负角", () => {
  const d = new Drive();
  for (let i = 0; i < 120; i++) d.aimTurret(1 / 60, cameraAt(1.2), 0, 0, stats);
  const want = Math.atan2(1.2 - P.muzzleY, 12);
  assert.ok(Math.abs(d.gunPitch - want) < 1e-6);
});

test("炮塔偏航仍按 turretRate 追，且不受俯仰影响", () => {
  const d = new Drive();
  const cam = cameraAt(40);
  d.aimTurret(1 / 60, cam, 0, 0, stats);
  assert.ok(Math.abs(d.turretYaw - P.turretRate / 60) < 1e-9);
});

test("松手后俯仰保持：没有输入时 gunPitch 不变", () => {
  const d = new Drive();
  const cam = cameraAt(40);
  for (let i = 0; i < 30; i++) d.aimTurret(1 / 60, cam, 0, 0, stats);
  const held = d.gunPitch;
  d.coast(1);
  assert.equal(d.gunPitch, held);
});
