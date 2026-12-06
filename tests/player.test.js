import test from "node:test";
import assert from "node:assert/strict";
import { Drive } from "../src/sim/player/drive.js";
import { Combat } from "../src/sim/player/combat.js";
import { Weapons } from "../src/sim/player/weapons.js";
import { readControls } from "../src/game/player/controller.js";
import { makePlayerStats } from "../src/game/upgrades.js";
import { CFG } from "../src/config.js";
import { wrapAngle } from "../src/core/math.js";

const P = CFG.player;

function stats(over) {
  return Object.assign(makePlayerStats(), over || {});
}

function input(opts = {}) {
  const keys = opts.keys || [];
  return {
    mouse: { left: !!opts.left, right: !!opts.right },
    clicked: {},
    down: (code) => keys.includes(code)
  };
}

function freeWorld() {
  return { resolve() {} };
}

function stepFor(drive, seconds, controls, dt = 1 / 60, world = freeWorld()) {
  const s = stats();
  for (let t = 0; t < seconds; t += dt) drive.step(dt, controls, s, world);
  return s;
}

test("前进加速到极速并保持", () => {
  const d = new Drive();
  stepFor(d, 4, { throttle: 1, steer: 0 });
  assert.ok(Math.abs(d.speed - P.maxSpeed) < 1e-6);
});

test("松油门按加速率滑行，反向才用制动", () => {
  const s = stats();
  const d = new Drive();
  d.speed = 5;
  d.step(0.1, { throttle: 0, steer: 0 }, s, freeWorld());
  assert.ok(Math.abs(d.speed - (5 - P.accel * 0.1)) < 1e-9);

  d.speed = 5;
  d.step(0.1, { throttle: -1, steer: 0 }, s, freeWorld());
  assert.ok(Math.abs(d.speed - (5 - P.brake * 0.1)) < 1e-9);
});

test("倒车速度被 maxReverse 截断", () => {
  const d = new Drive();
  stepFor(d, 3, { throttle: -1, steer: 0 });
  assert.ok(Math.abs(d.speed + P.maxReverse) < 1e-6);
});

test("高速转向按 turnHighSpeed 衰减", () => {
  const s = stats();
  const fast = new Drive();
  fast.speed = P.maxSpeed;
  const h0 = fast.heading;
  fast.step(0.1, { throttle: 1, steer: 1 }, s, freeWorld());
  const fastTurn = Math.abs(fast.heading - h0);

  const slow = new Drive();
  slow.speed = 1;
  const h1 = slow.heading;
  slow.step(0.1, { throttle: 1, steer: 1 }, s, freeWorld());
  const slowTurn = Math.abs(slow.heading - h1);

  assert.ok(fastTurn < slowTurn);
  assert.ok(Math.abs(fastTurn - P.turnRate * P.turnHighSpeed * 0.1) < 1e-6);
  assert.ok(Math.abs(slowTurn - P.turnRate * 0.1) < 1e-6);
});

test("倒车时转向左右互换", () => {
  const s = stats();
  const fwd = new Drive();
  fwd.speed = 2;
  fwd.step(0.1, { throttle: 0, steer: 1 }, s, freeWorld());

  const back = new Drive();
  back.speed = -2;
  back.step(0.1, { throttle: 0, steer: 1 }, s, freeWorld());
  assert.ok(back.heading < 0 && fwd.heading > 0);
});

test("车体转向连带炮塔：按 turretDrag 比例带走", () => {
  const d = new Drive();
  d.aim.x = 0;
  d.aim.z = 100;
  const h0 = d.heading;
  const t0 = d.turretYaw;
  d.step(0.1, { throttle: 0, steer: 1 }, stats(), freeWorld());
  const dHead = wrapAngle(d.heading - h0);
  const dTurret = wrapAngle(d.turretYaw - t0);
  assert.ok(Math.abs(dHead) > 1e-3);
  assert.ok(Math.abs(dTurret - dHead * P.turretDrag) < 1e-9);
});

test("偏差到 turretLagMax 后不再继续被带走", () => {
  const d = new Drive();
  d.aim.x = 0;
  d.aim.z = 100;
  d.turretYaw = P.turretLagMax + 0.15;
  const t0 = d.turretYaw;
  d.step(0.1, { throttle: 0, steer: 1 }, stats(), freeWorld());
  assert.equal(d.turretYaw, t0);
});

test("倒车转向时炮塔同样被带着走", () => {
  const d = new Drive();
  d.speed = -3;
  d.step(0.1, { throttle: 0, steer: 1 }, stats(), freeWorld());
  assert.ok(d.heading < 0);
  assert.ok(d.turretYaw < 0);
  assert.ok(Math.abs(d.turretYaw) < Math.abs(d.heading));
});

test("撞墙：实际位移不足时速度指数衰减", () => {
  const d = new Drive();
  d.speed = 5;
  const wall = { resolve: (pos) => { pos.x = 0; pos.z = 0; } };
  d.step(0.1, { throttle: 1, steer: 0 }, stats(), wall);
  assert.ok(d.speed < 5 * 0.5);
});

test("受伤扣装甲并置闪白，归零后死亡", () => {
  const c = new Combat(makePlayerStats);
  assert.equal(c.hit(30), 30);
  assert.equal(c.hp, P.maxHp - 30);
  assert.equal(c.hurtFlash, 0.25);

  c.hit(1000);
  assert.equal(c.hp, 0);
  assert.equal(c.alive, false);
  assert.equal(c.hit(10), 0, "已死亡不再结算");
});

test("护盾抵挡一次伤害后进入充能", () => {
  const c = new Combat(makePlayerStats);
  c.stats.shieldLevel = 1;
  c.stats.shieldCooldown = 12;
  c.shieldReady = true;

  assert.equal(c.hit(30), 0);
  assert.equal(c.absorbed, true);
  assert.equal(c.hp, c.stats.maxHp);
  assert.equal(c.shieldReady, false);
  assert.equal(c.shieldTimer, 12);

  assert.equal(c.hit(30), 30, "护盾破后照常扣血");
});

test("护盾充能进度随计时推进", () => {
  const c = new Combat(makePlayerStats);
  c.stats.shieldLevel = 1;
  c.stats.shieldCooldown = 12;
  c.shieldReady = false;
  c.shieldTimer = 12;
  c.update(6);
  assert.ok(Math.abs(c.shieldProgress - 0.5) < 1e-9);
  c.update(6);
  assert.equal(c.shieldReady, true);
  assert.equal(c.shieldProgress, 1);
});

test("治疗被装甲上限截断", () => {
  const c = new Combat(makePlayerStats);
  c.hp = P.maxHp - 10;
  assert.equal(c.heal(50), 10);
  assert.equal(c.hp, P.maxHp);
});

test("主炮按装填时间开火，机枪按射速开火", () => {
  const w = new Weapons();
  const s = stats();
  let shots = 0;
  const actions = { cannon: () => { shots++; }, mg: () => { shots++; } };

  w.fire(s, input({ left: true }), actions);
  assert.equal(shots, 1);
  assert.ok(Math.abs(w.reload - s.reload) < 1e-9);

  w.fire(s, input({ left: true }), actions);
  assert.equal(shots, 1, "装填中不能开炮");

  w.tick(s.reload);
  w.fire(s, input({ left: true }), actions);
  assert.equal(shots, 2);

  w.fire(s, input({ right: true }), actions);
  assert.equal(shots, 3);
  w.fire(s, input({ right: true }), actions);
  assert.equal(shots, 3, "射速闸门");
  w.tick(1 / s.mgRate);
  w.fire(s, input({ right: true }), actions);
  assert.equal(shots, 4);
});

test("操作映射：W/S 与 A/D，死亡时不接受输入", () => {
  assert.deepEqual(readControls(input({ keys: ["KeyW", "KeyA"] }), true), { throttle: 1, steer: 1 });
  assert.deepEqual(readControls(input({ keys: ["KeyS", "KeyD"] }), true), { throttle: -1, steer: -1 });
  assert.deepEqual(readControls(input({ keys: ["KeyW", "KeyA"] }), false), { throttle: 0, steer: 0 });
});

test("机枪弹链：每次开火扣 1 发，打空 300 发进入 3s 换弹", () => {
  const w = new Weapons();
  const s2 = stats();
  const actions = { cannon: () => {}, mg: () => {} };
  const MG = CFG.mg;
  let shots = 0;
  for (let i = 0; i < 400 && shots < MG.ammo; i++) {
    if (w.fire(s2, input({ right: true }), actions)) shots++;
    w.tick(1 / s2.mgRate);
  }
  assert.equal(shots, MG.ammo, "打空整条弹链（每次开火 1 发）");
  assert.equal(w.mgAmmo, 0);
  assert.ok(w.mgReload > 0 && w.mgReload <= MG.reload, "自动进入换弹");

  w.tick(MG.reload / 2);
  assert.equal(w.fire(s2, input({ right: true }), actions), false, "换弹中不能开火");
  w.tick(MG.reload / 2 + 1e-6);
  assert.equal(w.mgAmmo, MG.ammo, "换弹完成补满");
  assert.equal(w.fire(s2, input({ right: true }), actions), true);
});

test("武器切换：2 同轴 / 3 防空，只开选中的那一挺", () => {
  const w = new Weapons();
  const s = stats();
  const calls = { coax: 0, aa: 0 };
  const actions = { cannon: () => {}, coax: () => { calls.coax++; }, aa: () => { calls.aa++; } };

  assert.equal(w.mgMode, "coax", "默认同轴");
  w.fire(s, input({ right: true }), actions);
  assert.deepEqual(calls, { coax: 1, aa: 0 }, "默认只开同轴");

  w.setMgMode("aa");
  w.tick(1 / s.mgRate);
  w.fire(s, input({ right: true }), actions);
  assert.deepEqual(calls, { coax: 1, aa: 1 }, "切到防空后只开防空");
  assert.equal(w.mgAmmo, CFG.mg.ammo - 2, "两挺共用一条弹链");

  w.setMgMode("bogus");
  assert.equal(w.mgMode, "aa", "非法值不改当前选择");
});
