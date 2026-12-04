import { test } from "node:test";
import assert from "node:assert/strict";
import { contacts } from "../src/sim/collision/contacts.js";
import { separate } from "../src/sim/collision/separate.js";

function makePlayer(over = {}) {
  const p = {
    pos: { x: 0, z: 0 },
    radius: 1.7,
    alive: true,
    knock: (dx, dz, impulse) => { p.knocked = { dx, dz, impulse }; }
  };
  return Object.assign(p, over);
}

function makeEnemy(type, over = {}) {
  return Object.assign({
    type,
    alive: true,
    x: 0,
    z: 0,
    r: 1,
    hp: 10,
    dmgMul: 1,
    def: {},
    boss: { phase: "volley", hit: false }
  }, over);
}

function spyCtx() {
  const calls = { hurt: [], trauma: [], kill: [] };
  return {
    calls,
    hurtPlayer: (n, x, z) => calls.hurt.push({ n, x, z }),
    trauma: (n) => calls.trauma.push(n),
    kill: (e, opts) => calls.kill.push({ e, opts })
  };
}

test("contacts：自爆车贴脸对玩家造成爆炸伤害并自毁", () => {
  const ctx = spyCtx();
  const player = makePlayer();
  const e = makeEnemy("kamikaze", {
    x: 1,
    z: 0,
    r: 1,
    dmgMul: 1.5,
    def: { contactMargin: 0.3, blastDamage: 30 }
  });
  contacts([e], player, ctx);
  assert.equal(e.selfDestruct, true);
  assert.equal(ctx.calls.hurt.length, 1);
  assert.equal(ctx.calls.hurt[0].n, 45);
  assert.equal(ctx.calls.kill.length, 1);
  assert.deepEqual(ctx.calls.kill[0].opts, { depth: 0 });
});

test("contacts：Boss 冲撞只命中一次，并击退玩家", () => {
  const ctx = spyCtx();
  const player = makePlayer();
  const e = makeEnemy("boss", {
    x: 2,
    z: 0,
    r: 2,
    dmgMul: 2,
    boss: { phase: "charge", hit: false },
    def: { charge: { margin: 0.5, damage: 30, knockback: 9 } }
  });
  contacts([e], player, ctx);
  contacts([e], player, ctx);
  assert.equal(e.boss.hit, true);
  assert.equal(ctx.calls.hurt.length, 1, "第二次不应再造成伤害");
  assert.equal(ctx.calls.hurt[0].n, 60);
  assert.deepEqual(ctx.calls.trauma, [0.6]);
  assert.ok(player.knocked, "玩家应被击退");
  assert.equal(player.knocked.impulse, 9);
});

test("contacts：距离不够时不触发", () => {
  const ctx = spyCtx();
  const player = makePlayer();
  const far = makeEnemy("kamikaze", { x: 20, r: 1, def: { contactMargin: 0.3, blastDamage: 30 } });
  contacts([far], player, ctx);
  assert.equal(ctx.calls.hurt.length, 0);
  assert.equal(ctx.calls.kill.length, 0);
});

test("separate：两个轻敌相互推开到半径和", () => {
  const world = { resolve: () => {} };
  const a = makeEnemy("buggy", { x: -0.2, z: 0, r: 1 });
  const b = makeEnemy("buggy", { x: 0.2, z: 0, r: 1 });
  separate([a, b], makePlayer({ pos: { x: 50, z: 50 } }), world);
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  assert.ok(Math.abs(d - 2) < 1e-6, `分离后距离应等于半径和，实际 ${d}`);
});

test("separate：重型敌人不动，只推对方", () => {
  const world = { resolve: () => {} };
  const mortar = makeEnemy("mortar", { x: 0, z: 0, r: 1, });
  const buggy = makeEnemy("buggy", { x: 1, z: 0, r: 1 });
  separate([mortar, buggy], makePlayer({ pos: { x: 50, z: 50 } }), world);
  assert.equal(mortar.x, 0, "迫击炮不应被推动");
  assert.ok(Math.abs(buggy.x - 2) < 1e-6, `越野车应被推到 x=2，实际 ${buggy.x}`);
});

test("separate：无人机豁免与玩家的分离，Boss 则把玩家挤开", () => {
  const resolved = [];
  const world = { resolve: (o, r) => resolved.push({ o, r }) };
  const drone = makeEnemy("drone", { x: 0.5, z: 0, r: 1 });
  const player = makePlayer();
  separate([drone], player, world);
  assert.equal(drone.x, 0.5, "无人机应保持原位");

  const boss = makeEnemy("boss", { x: 2, z: 0, r: 2, boss: { phase: "volley" } });
  separate([boss], player, world);
  assert.ok(player.pos.x < 0, "玩家应被 Boss 挤开");
  assert.equal(boss.x, 2, "Boss 不应被推动");
  assert.ok(resolved.some((r) => r.o === player.pos), "玩家位置应经过 world.resolve");
});
