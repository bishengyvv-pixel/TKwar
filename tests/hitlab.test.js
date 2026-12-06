import test from "node:test";
import assert from "node:assert/strict";
import { MODULES } from "../src/sim/player/modules.js";
import { buildShot, toWorld, faceCenter, rotateY, faceAtAngle } from "../src/sim/player/hitlab.js";

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

test("正面中心点落在包围盒前表面", () => {
  const box = MODULES.hullFront.box;
  const p = faceCenter(box, "front");
  assert.equal(p.z, box[5]);
  assert.ok(p.x > box[0] && p.x < box[3]);
  assert.ok(p.y > box[1] && p.y < box[4]);
});

test("默认命中方向指向车体内部", () => {
  const s = buildShot({ moduleId: "hullFront", face: "front" });
  assert.equal(s.dz, -1);
  assert.equal(s.dx, 0);
  const top = buildShot({ moduleId: "turret", face: "top" });
  assert.equal(top.dy, -1);
});

test("角度让方向偏斜但保持单位长度", () => {
  const s = buildShot({ moduleId: "hullFront", face: "front", angle: Math.PI / 6 });
  const len = Math.hypot(s.dx, s.dy, s.dz);
  assert.ok(near(len, 1, 1e-9));
  assert.ok(s.dx < 0 && s.dz < 0);
  assert.ok(Math.abs(s.dz) > Math.abs(s.dx));
});

test("toWorld 按车体朝向旋转命中点与方向", () => {
  const s = { x: 0, y: 1, z: 2, dx: 0, dy: 0, dz: -1 };
  const w = toWorld(s, { x: 10, z: 5 }, Math.PI / 2);
  // 车头朝 +x 时，车体前方的点落在世界 +x 方向
  assert.ok(near(w.x, 12, 1e-9));
  assert.ok(near(w.z, 5, 1e-9));
  assert.ok(near(w.dz, 0, 1e-9));
  assert.ok(near(w.dx, -1, 1e-9));
});

test("rotateY 保持 y 分量", () => {
  const v = rotateY({ x: 1, y: 3, z: 0 }, Math.PI / 2);
  assert.equal(v.y, 3);
  assert.ok(near(v.z, -1, 1e-9));
});

test("大角度会被标记为斜入射", () => {
  assert.equal(faceAtAngle("front", Math.PI / 6), "front");
  assert.equal(faceAtAngle("front", Math.PI / 3), "side");
  assert.equal(faceAtAngle("top", Math.PI / 3), "top");
});

test("命中点能被模块判定认出（与 resolveHit 的对接口径一致）", async () => {
  const { resolveHit, createModuleState } = await import("../src/sim/player/modules.js");
  const s = buildShot({ moduleId: "trackL", face: "left" });
  const res = resolveHit(
    { amount: 10, pen: 30, kind: "ap", ...s, pos: { x: 0, z: 0 }, heading: 0, turretYaw: 0 },
    createModuleState(),
    () => 0.5
  );
  assert.equal(res.moduleId, "trackL");
  assert.equal(res.face, "left");
  assert.equal(res.thickness, 30);
  assert.equal(res.penetrated, true);
});

// ---------- 射线 → 模块（16-hitlab.md） ----------

test("rayBox：从正前方打到首上表面", async () => {
  const { rayBox } = await import("../src/sim/player/hitlab.js");
  const box = MODULES.hullFront.box;
  const t = rayBox({ x: 0, y: 0.9, z: 6 }, { x: 0, y: 0, z: -1 }, box);
  assert.ok(near(t, 6 - box[5], 1e-9), "命中点应落在 z=box[5]");
});

test("rayBox：擦肩而过返回 null", async () => {
  const { rayBox } = await import("../src/sim/player/hitlab.js");
  const box = MODULES.turret.box;
  const t = rayBox({ x: 8, y: 1.8, z: 6 }, { x: 0, y: 0, z: -1 }, box);
  assert.equal(t, null);
});

test("rayModule：正面射线先命中炮塔，再轮到首上", async () => {
  const { rayModule } = await import("../src/sim/player/hitlab.js");
  const hit = rayModule({ x: 0, y: 1.8, z: 8 }, { x: 0, y: 0, z: -1 }, { pos: { x: 0, z: 0 }, heading: 0, turretYaw: 0 });
  assert.equal(hit.id, "turret");
  assert.equal(hit.face, "front");
  assert.equal(Math.round(hit.thickness), 120);
  const low = rayModule({ x: 0, y: 0.9, z: 8 }, { x: 0, y: 0, z: -1 }, { pos: { x: 0, z: 0 }, heading: 0, turretYaw: 0 });
  assert.equal(low.id, "hullFront");
});

test("rayModule：斜入射让它先打到相邻盒，并且厚度变大", async () => {
  const { rayModule } = await import("../src/sim/player/hitlab.js");
  const hit = rayModule({ x: -8, y: 0.9, z: 8 }, { x: 0.7, y: 0, z: -0.7 }, { pos: { x: 0, z: 0 }, heading: 0, turretYaw: 0 });
  assert.ok(hit, "应当命中车体");
  assert.ok(hit.thickness > 30, "斜着打等效厚度应大于侧甲 30mm");
});

test("shotFromRay：方向和命中点可直接交给 resolveHit", async () => {
  const { shotFromRay } = await import("../src/sim/player/hitlab.js");
  const { resolveHit, createModuleState } = await import("../src/sim/player/modules.js");
  const shot = shotFromRay({ x: 0, y: 1.8, z: 8 }, { x: 0, y: 0, z: -2 }, { pos: { x: 0, z: 0 }, heading: 0, turretYaw: 0 });
  assert.ok(near(Math.hypot(shot.dx, shot.dy, shot.dz), 1, 1e-9));
  const res = resolveHit({ amount: 260, pen: 140, kind: "ap", ...shot, pos: { x: 0, z: 0 }, heading: 0, turretYaw: 0 }, createModuleState(), () => 0.5);
  assert.equal(res.penetrated, true);
  assert.equal(res.moduleId, "turret");
});

// ---------- 档案（16-hitlab.md §4/§5） ----------

test("弹药档案字段齐全且穿深/伤害为正", async () => {
  const { AMMO, AMMO_ORDER, DEFAULT_AMMO, getAmmo } = await import("../src/sim/ammo.js");
  assert.ok(AMMO_ORDER.length >= 4);
  for (const id of AMMO_ORDER) {
    const a = AMMO[id];
    assert.equal(a.id, id);
    assert.ok(a.name && a.kind && a.sound, id + " 缺字段");
    assert.ok(a.pen > 0 && a.damage > 0, id + " 数值非法");
    assert.ok(["ap", "he", "mg"].includes(a.kind), id + " 弹种非法");
  }
  assert.equal(getAmmo(DEFAULT_AMMO).id, DEFAULT_AMMO);
  assert.equal(getAmmo("nope").id, DEFAULT_AMMO);
});

test("载具档案自洽：order 覆盖全部模块、turretIds 是子集、可失效模块都有 hp", async () => {
  const { VEHICLES } = await import("../src/sim/vehicles/index.js");
  for (const [key, v] of Object.entries(VEHICLES)) {
    assert.equal(v.id, key);
    assert.ok(v.centerY > 0);
    const ids = Object.keys(v.modules);
    assert.equal(v.order.length, ids.length, key + " order 与 modules 数量不一致");
    for (const id of v.order) assert.ok(v.modules[id], key + " order 里有未知模块 " + id);
    for (const id of v.turretIds) assert.ok(v.order.includes(id), key + " turretIds 不在 order 里");
    for (const id of v.order) {
      const m = v.modules[id];
      if (m.structural) continue;
      assert.ok(m.hp > 0, key + " 可失效模块缺 hp：" + id);
    }
  }
});

