import test from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../src/config.js";
import { ChaseCamera } from "../src/render/camera.js";

const C = CFG.camera;
const player = { heading: 0, pos: { x: 0, z: 0 } };

function rig() {
  const cam = new ChaseCamera(16 / 9);
  cam.yaw = 0;
  cam.pitch = Math.atan2(C.up, C.back);
  cam.center.x = 0;
  cam.center.z = 0;
  return cam;
}

test("远机位：默认停在车后 12.5、高 6", () => {
  const cam = rig();
  cam._targets();
  assert.ok(Math.abs(cam._tp.x) < 1e-9);
  assert.ok(Math.abs(cam._tp.y - C.up) < 1e-6);
  assert.ok(Math.abs(cam._tp.z + C.back) < 1e-6);
});

test("近机位：车长塔正上方，车后 0.78、左偏 0.32、高 2.6", () => {
  const cam = rig();
  cam.near = 1;
  cam._targets();
  assert.ok(Math.abs(cam._tp.y - C.nearUp) < 1e-6, "高度取 nearUp");
  assert.ok(Math.abs(cam._tp.z + C.nearBack) < 1e-6, "车后取 nearBack");
  assert.ok(Math.abs(cam._tp.x + C.nearSide) < 1e-6, "yaw=0 时左侧偏移即 -nearSide");
});

test("前移只推轨：视线方向在两套机位下一致", () => {
  const cam = rig();
  cam._targets();
  const dirFar = cam._dir.clone();
  cam.near = 1;
  cam._targets();
  const dirNear = cam._dir.clone();
  assert.ok(dirFar.distanceTo(dirNear) < 1e-9, "方向必须完全相同");
});

test("混合：near=0.5 时位置在中间，朝向仍沿同一方向", () => {
  const cam = rig();
  cam.near = 0.5;
  cam._targets();
  assert.ok(Math.abs(cam._tp.z + (C.back + C.nearBack) / 2) < 1e-6);
  assert.ok(Math.abs(cam._tp.y - (C.up + C.nearUp) / 2) < 1e-6);
  const look = cam._tl.clone().sub(cam._tp).normalize();
  assert.ok(look.distanceTo(cam._dir) < 1e-9);
});

test("FOV 与近裁剪面随 blend 插值", () => {
  const cam = rig();
  cam.near = 0;
  cam._lens();
  assert.equal(cam.camera.fov, C.fov);
  assert.equal(cam.camera.near, 0.5);
  cam.near = 1;
  cam._lens();
  assert.equal(cam.camera.fov, C.nearFov);
  assert.ok(Math.abs(cam.camera.near - C.nearPlane) < 1e-9);
});

test("按住 Z：0.21s 内 blend 到 95% 以上，松开回位", () => {
  const cam = rig();
  cam.setNear(1);
  for (let i = 0; i < 13; i++) cam.update(1 / 60, player); // 0.216s
  assert.ok(cam.near > 0.95, `0.21s 应到 95% 以上，实际 ${cam.near.toFixed(3)}`);
  cam.setNear(0);
  for (let i = 0; i < 40; i++) cam.update(1 / 60, player);
  assert.ok(cam.near < 0.001);
});

test("nearAlways：默认在近机位，按住 Z 反而拉远", () => {
  const prev = C.nearAlways;
  C.nearAlways = true;
  try {
    const cam = rig();
    cam.setNear(0);
    for (let i = 0; i < 40; i++) cam.update(1 / 60, player);
    assert.ok(cam.near > 0.99, "nearAlways 默认贴近");
    cam.setNear(1);
    for (let i = 0; i < 40; i++) cam.update(1 / 60, player);
    assert.ok(cam.near < 0.01, "按住 Z 拉远");
  } finally {
    C.nearAlways = prev;
  }
});

test("snap 重置到远机位并复位 FOV", () => {
  const cam = rig();
  cam.near = 1;
  cam._lens();
  cam.snap(player);
  assert.equal(cam.near, 0);
  assert.equal(cam.camera.fov, C.fov);
  assert.ok(Math.abs(cam.pos.z + C.back) < 1e-6);
});

test("近机位鼠标灵敏度轻微下降", () => {
  const far = rig();
  far.near = 0;
  far.applyLook(100, 0);
  const near = rig();
  near.near = 1;
  near.applyLook(100, 0);
  assert.ok(Math.abs(near.yaw) < Math.abs(far.yaw), "近机位转得略慢");
  assert.ok(Math.abs(near.yaw / far.yaw - C.nearSens) < 1e-6);
});

test("Z 切换：toggleNear 往返，snap 复位到默认", () => {
  const cam = rig();
  assert.equal(cam.nearMode, C.nearAlways);
  assert.equal(cam.toggleNear(), !C.nearAlways);
  assert.equal(cam.toggleNear(), C.nearAlways);
  cam.toggleNear();
  cam.snap(player);
  assert.equal(cam.nearMode, C.nearAlways, "开新局回到默认机位");
});