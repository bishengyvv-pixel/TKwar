// 防空机枪架：独立偏航/俯仰、相对炮塔的角度、与炮塔环失效的联动。
import test from "node:test";
import assert from "node:assert/strict";
import { Drive } from "../src/sim/player/drive.js";
import { CFG } from "../src/config.js";

const A = CFG.aa;
const P = CFG.player;

function cam(aim) {
  return {
    screenAim(ndcX, ndcY, out) {
      out.x = aim.x;
      out.y = aim.y;
      out.z = aim.z;
      return true;
    }
  };
}

test("防空枪架：偏航以 100°/s 追瞄准点", () => {
  const d = new Drive();
  const c = cam({ x: 100, y: 2, z: 0 });
  d.aimMount(0.1, c, 0, 0);
  assert.ok(Math.abs(d.mgWorldYaw - A.yawRate * 0.1) < 1e-9);
  assert.ok(Math.abs(d.mgYaw - d.mgWorldYaw) < 1e-9);
});

test("防空枪架：mgYaw 是相对炮塔的角，炮塔转了它会反算", () => {
  const d = new Drive();
  d.mgWorldYaw = 1;
  d.turretYaw = 0.4;
  const dir = 1;
  const c = cam({ x: Math.sin(dir) * 200, y: 2, z: Math.cos(dir) * 200 });
  d.aimMount(0.016, c, 0, 0);
  assert.ok(Math.abs(d.mgWorldYaw - 1) < 1e-6, "枪架世界角不动");
  assert.ok(Math.abs(d.mgYaw - (1 - 0.4)) < 1e-6);
});

test("防空枪架：俯仰 80°/s，夹在 -12°…+85°", () => {
  const d = new Drive();
  const up = cam({ x: 0, y: 500, z: 10 });
  d.aimMount(0.05, up, 0, 0);
  assert.ok(Math.abs(d.mgPitch - A.pitchRate * 0.05) < 1e-9, "第一帧按速率上升");
  for (let i = 0; i < 120; i++) d.aimMount(0.05, up, 0, 0);
  assert.ok(d.mgPitch <= A.pitchMax + 1e-9, "不超过 +85°");

  const down = cam({ x: 0, y: -500, z: 10 });
  for (let i = 0; i < 240; i++) d.aimMount(0.05, down, 0, 0);
  assert.ok(d.mgPitch >= A.pitchMin - 1e-9, "不低于 -12°");
});

test("炮塔环失效：炮塔卡住，防空枪架仍能转满", () => {
  const d = new Drive();
  // 把炮塔转速压到下限 0.08 rad/s
  const stats = { traverseMul: 0.08 / P.turretRate };
  const right = cam({ x: 100, y: 2, z: 0 });
  for (let i = 0; i < 40; i++) {
    d.aimTurret(0.05, right, 0, 0, stats);
    d.aimMount(0.05, right, 0, 0);
  }
  assert.ok(Math.abs(d.turretYaw) < 0.2, "炮塔几乎没动");
  assert.ok(Math.abs(d.mgWorldYaw) > 1.5, "枪架已转到右侧");
});

test("防空枪架参数在合理区间", () => {
  assert.equal(CFG.mg.ammo, 300);
  assert.equal(CFG.mg.reload, 3.0);
  assert.equal(CFG.mg.damage * CFG.mg.rate * 2, 120, "两挺齐射的 DPS 持平旧机枪");
  assert.ok(A.yawRate > 1.7 && A.yawRate < 1.8);
  assert.ok(A.pitchMax > 1.4);
});
