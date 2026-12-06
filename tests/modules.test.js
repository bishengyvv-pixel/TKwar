// 模块化受击：命中判定、等效厚度、穿透、模块失效系数与结构兜底。
import test from "node:test";
import assert from "node:assert/strict";
import {
  MODULES, createModuleState, resolveHit, moduleEffects, pickModule, faceOf
} from "../src/sim/player/modules.js";
import { Combat } from "../src/sim/player/combat.js";
import { makePlayerStats } from "../src/game/upgrades.js";

const POS = { x: 0, z: 0 };
const ev = (over) => Object.assign({
  amount: 60, x: 0, y: 1, z: 1, dx: 0, dy: 0, dz: -1,
  kind: "ap", pen: 120, pos: POS, heading: 0, turretYaw: 0
}, over);

test("正面 120mm 穿深击穿首上（100mm），按结构部位结算", () => {
  const res = resolveHit(ev({}), createModuleState());
  assert.equal(res.penetrated, true);
  assert.equal(res.text, "击穿");
  assert.equal(res.moduleId, "hullFront");
  assert.equal(res.face, "front");
  assert.ok(res.thickness >= 100 && res.thickness < 140);
  assert.ok(res.structureLoss > 0);
});

test("越野车 AP45 打正面未击穿，只掉 0 结构", () => {
  const res = resolveHit(ev({ pen: 45, amount: 8 }), createModuleState());
  assert.equal(res.penetrated, false);
  assert.equal(res.structureLoss, 0);
  assert.equal(res.text, "未击穿");
});

test("无人机机枪打不穿，只磨 1 点结构", () => {
  const res = resolveHit(ev({ kind: "mg", pen: 10, amount: 5 }), createModuleState());
  assert.equal(res.penetrated, false);
  assert.equal(res.structureLoss, 1);
});

test("AP45 从侧面打履带：30mm 被击穿，履带掉血、结构掉 10%", () => {
  const st = createModuleState();
  const res = resolveHit(ev({ x: 1.25, z: 0, dx: -1, dz: 0, pen: 45, amount: 30, y: 0.4 }), st);
  assert.equal(res.penetrated, true);
  assert.equal(res.moduleId, "trackR");
  assert.equal(res.face, "right");
  assert.equal(st.list.trackR.hp, 30);
  assert.ok(Math.abs(res.structureLoss - 3) < 1e-6);
});

test("履带打空即失效：极速 ×0.35、转向 ×0.4", () => {
  const st = createModuleState();
  for (let i = 0; i < 3; i++) resolveHit(ev({ x: 1.25, z: 0, dx: -1, dz: 0, pen: 45, amount: 30, y: 0.4 }), st);
  assert.equal(st.list.trackR.broken, true);
  assert.equal(st.brokenCount, 1);
  const m = moduleEffects(st, { traverseMul: 1 });
  assert.ok(Math.abs(m.speed - 0.35) < 1e-9);
  assert.ok(Math.abs(m.turn - 0.4) < 1e-9);
});

test("炮塔环失效：转速 ×0.35，且不低于 0.08 rad/s", () => {
  const st = createModuleState();
  st.list.turretRing.hp = 0;
  st.list.turretRing.broken = true;
  st.brokenCount = 1;
  const m = moduleEffects(st, { traverseMul: 1 });
  assert.ok(Math.abs(m.turret - 0.35) < 1e-9);
  // 0.2391 × 0.35 = 0.0837 rad/s，刚好高于 0.08 的下限
  assert.ok(0.2391 * m.turret >= 0.08);
  // 再叠加别的减益时兜底到 0.08 rad/s
  const slow = moduleEffects(st, { traverseMul: 0.5 });
  assert.ok(Math.abs(0.2391 * 0.5 * slow.turret - 0.08) < 1e-6, "炮塔转速不低于 0.08 rad/s");
});

test("已有 2 个模块失效后，第三个不再失效，改扣结构", () => {
  const st = createModuleState();
  st.list.trackL.broken = true;
  st.list.trackR.broken = true;
  st.brokenCount = 2;
  const res = resolveHit(ev({ x: 0, y: 0.8, z: -1, dx: 0, dz: 1, pen: 60, amount: 40 }), st);
  assert.equal(res.penetrated, true);
  assert.equal(res.broke, null);
  assert.equal(st.list.engine.broken, false);
  assert.ok(Math.abs(res.structureLoss - 20) < 1e-6);
});

test("发动机失效：极速 ×0.5、加速 ×0.4", () => {
  const st = createModuleState();
  st.list.engine.broken = true;
  const m = moduleEffects(st, { traverseMul: 1 });
  assert.ok(Math.abs(m.speed - 0.5) < 1e-9);
  assert.ok(Math.abs(m.accel - 0.4) < 1e-9);
});

test("迫击炮顶攻：顶部 25mm 必被 60mm 穿深击穿", () => {
  const st = createModuleState();
  const res = resolveHit(ev({ x: 0, y: 2.25, z: 0, dx: 0, dy: -1, dz: 0, kind: "he", pen: 60, amount: 22 }), st);
  assert.equal(res.penetrated, true);
  assert.equal(res.face, "top");
  assert.ok(res.thickness <= 30);
});

test("结构归零即死亡；护盾只挡击穿", () => {
  const c = new Combat(makePlayerStats);
  c.stats.shieldLevel = 1;
  c.shieldReady = true;
  // 未击穿：不消耗护盾
  const a = c.hit(ev({ pen: 45, amount: 8 }));
  assert.equal(a.absorbed, false);
  assert.equal(c.shieldReady, true);
  // 击穿：护盾吸收，结构不掉
  const hp = c.hp;
  const b = c.hit(ev({ pen: 120, amount: 80 }));
  assert.equal(b.absorbed, true);
  assert.equal(c.hp, hp);
  // 护盾就绪前，穿透直接打结构
  c.shieldReady = false;
  c.hit(ev({ pen: 120, amount: 800 }));
  assert.equal(c.alive, false);
  assert.equal(c.hp, 0);
});

test("命中点落在车体外：按爆炸/机枪规则扣结构", () => {
  const st = createModuleState();
  const he = resolveHit(ev({ x: 40, z: 40, amount: 30, kind: "he", pen: 0 }), st);
  assert.equal(he.penetrated, false);
  assert.ok(Math.abs(he.structureLoss - 4.5) < 1e-6);
  assert.equal(he.text, "未命中车体");
});

test("命中面与射向：从后往前打选 rear，从下往上打选 bottom", () => {
  assert.equal(faceOf({ x: 0, y: 0, z: 1 }), "rear");
  assert.equal(faceOf({ x: 0, y: 1, z: 0 }), "bottom");
  const st = createModuleState();
  const p = pickModule({ x: 0, y: 0.8, z: -0.9 }, POS, 0, 0);
  assert.equal(p.id, "engine");
  assert.ok(MODULES[p.id].hp > 0);
});
