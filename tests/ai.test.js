// AI 纯逻辑：兵种行为、脱困绕行、Boss 召唤与招式阶段。
import test from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../src/config.js";
import { droneBrain } from "../src/sim/ai/drone.js";
import { buggyBrain } from "../src/sim/ai/buggy.js";
import { kamikazeBrain } from "../src/sim/ai/kamikaze.js";
import { mortarBrain } from "../src/sim/ai/mortar.js";
import { moveToward, rescue } from "../src/sim/ai/movement.js";
import { bossBrain } from "../src/sim/ai/boss/controller.js";

function makeEnemy(type, x = 0, z = 20) {
  const def = CFG.enemies[type];
  const boss = type === "boss";
  return {
    type, def, tier: 1, wave: 5, x, z, y: 0, r: def.radius,
    hp: boss ? def.hpBase : def.hp, maxHp: boss ? def.hpBase : def.hp, dmgMul: 1,
    alive: true, age: 0, heading: 0, aim: 0,
    vx: 0, vz: 0, kx: 0, kz: 0,
    fire: 0, burst: 0, burstTimer: 0,
    orbitDir: 1, orbitR: 20, stuck: 0, detour: 0, detourDir: 1, recoil: 0, spin: 0,
    selfDestruct: false,
    boss: boss ? { phase: "volley", t: 0, volley: 0, dx: 0, dz: 1, hit: false, summoned: false, summon: def.summon.interval } : null
  };
}

function makeCtx(overrides = {}) {
  const shots = [];
  const mortars = [];
  const spawns = [];
  const sfx = [];
  const ctx = {
    player: { pos: { x: 0, z: 0 }, alive: true, radius: 1.7 },
    world: { alive: [], damageProp: () => true },
    vfx: { burst: () => {} },
    sfx: (n) => sfx.push(n),
    fireBullet: (...a) => shots.push(a),
    fireMortar: (...a) => mortars.push(a),
    barrelBlast: () => {},
    spawn: (t, x, z, w) => spawns.push({ t, x, z, w }),
    muzzle: () => ({ x: 0, y: 2, z: 20 }),
    muzzleFlash: () => {},
    ...overrides
  };
  return { ctx, shots, mortars, spawns, sfx };
}

test("无人机按间隔开火，玩家死亡后不再开火", () => {
  const { ctx, shots } = makeCtx();
  const e = makeEnemy("drone", 0, 12);
  e.fire = 0;
  droneBrain(e, 0.016, ctx);
  assert.equal(shots.length, 1);
  assert.equal(shots[0][2], CFG.enemies.drone.bulletSpeed);
  droneBrain(e, 0.016, ctx);
  assert.equal(shots.length, 1, "装填未到不应连发");
  ctx.player.alive = false;
  e.fire = 0;
  droneBrain(e, 0.016, ctx);
  assert.equal(shots.length, 1);
});

test("越野车一次两连发，间隔 burstGap", () => {
  const { ctx, shots } = makeCtx();
  const e = makeEnemy("buggy", 0, 20);
  e.fire = 0;
  buggyBrain(e, 0.016, ctx);
  assert.equal(shots.length, 0, "先进入连发状态");
  assert.equal(e.burst, CFG.enemies.buggy.burst);
  for (let i = 0; i < 20; i++) buggyBrain(e, 0.016, ctx);
  assert.equal(shots.length, 2, "0.32 秒内打完两连发");
  assert.equal(e.burst, 0);
});

test("自爆车朝玩家靠近", () => {
  const { ctx } = makeCtx();
  const e = makeEnemy("kamikaze", 0, 30);
  const before = Math.hypot(e.x, e.z);
  for (let i = 0; i < 60; i++) kamikazeBrain(e, 0.016, ctx);
  assert.ok(Math.hypot(e.x, e.z) < before - 1);
});

test("迫击炮按间隔抛射并带后坐", () => {
  const { ctx, mortars } = makeCtx();
  const e = makeEnemy("mortar", 10, 10);
  e.fire = 0;
  mortarBrain(e, 0.016, ctx);
  assert.equal(mortars.length, 1);
  assert.equal(mortars[0][1], ctx.player.pos.x);
  assert.equal(e.recoil, 1);
  mortarBrain(e, 0.016, ctx);
  assert.equal(mortars.length, 1);
});

test("卡住 1.5 秒后进入切线绕行", () => {
  const { ctx } = makeCtx();
  const e = makeEnemy("buggy", 0, 20);
  // 目标就是自身：速度给满但走不动，模拟被卡
  for (let i = 0; i < 76; i++) moveToward(e, e.x, e.z, 5, 0.02, 6, ctx);
  assert.ok(e.detour > 0.9);
  assert.ok(e.detourDir === 1 || e.detourDir === -1);
});

test("传送救援：落在 55 半径的出生环上并避开障碍", () => {
  const { ctx } = makeCtx();
  const e = makeEnemy("buggy", 0, 20);
  ctx.world.alive = [{ x: 0, z: 55, r: 3 }];
  rescue(e, ctx);
  const r = Math.hypot(e.x, e.z);
  assert.ok(Math.abs(r - 55) < 0.01);
  assert.ok(Math.hypot(e.x - 0, e.z - 55) > 3 + e.r + 1, "不能落在障碍里");
});

test("Boss 血量过半召唤三架无人机，之后按间隔再来", () => {
  const { ctx, spawns, sfx } = makeCtx();
  const boss = makeEnemy("boss", 0, 40);
  boss.hp = boss.maxHp * 0.4;
  bossBrain(boss, 0.016, ctx);
  assert.equal(spawns.length, 3);
  assert.ok(sfx.includes("summon"));
  for (let i = 0; i < 760; i++) bossBrain(boss, 0.016, ctx);
  assert.equal(spawns.length, 6);
});

test("Boss 招式按 齐射→停顿→预警→冲撞 推进", () => {
  const { ctx, shots } = makeCtx();
  const boss = makeEnemy("boss", 0, 40);
  // 齐射 6 秒：每 2.5 秒三发，共 3 轮
  for (let i = 0; i < 400; i++) bossBrain(boss, 0.016, ctx);
  assert.equal(boss.boss.phase, "pause1");
  assert.equal(shots.length, 9);
  for (let i = 0; i < 100; i++) bossBrain(boss, 0.016, ctx);
  assert.equal(boss.boss.phase, "warn");
  for (let i = 0; i < 70; i++) bossBrain(boss, 0.016, ctx);
  assert.equal(boss.boss.phase, "charge");
  assert.equal(boss.boss.hit, false);
});

test("Boss 冲撞撞毁沿途可破坏道具", () => {
  const { ctx } = makeCtx();
  const destroyed = [];
  ctx.world.alive = [{ x: 0, z: 30, r: 2, kind: "crate", indestructible: false }];
  ctx.world.damageProp = (o) => { destroyed.push(o.kind); return true; };
  const boss = makeEnemy("boss", 0, 40);
  boss.boss.phase = "charge";
  boss.boss.dx = 0;
  boss.boss.dz = -1;
  for (let i = 0; i < 200; i++) bossBrain(boss, 0.016, ctx);
  assert.ok(destroyed.includes("crate"));
});
