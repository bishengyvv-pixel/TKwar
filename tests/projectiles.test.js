import test from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../src/config.js";
import { stepShell, shellImpact } from "../src/sim/projectiles/shell.js";
import { barrelBlast } from "../src/sim/projectiles/barrel.js";
import { stepBullet } from "../src/sim/projectiles/bullet.js";
import { stepMortar } from "../src/sim/projectiles/mortar.js";

function enemy(x, z, extra = {}) {
  return { x, z, r: 0.9, alive: true, hp: 100, type: "drone", ...extra };
}

function baseCtx(over = {}) {
  const calls = { damage: [], knockback: [], hurtPlayer: [], sfx: [], bursts: [], sparks: [], trauma: [], props: 0, noteHit: 0, queue: [] };
  const ctx = {
    calls,
    enemies: [],
    props: [],
    player: { pos: { x: 0, z: 0 }, radius: 1.7, alive: true },
    playerPos: { x: 0, z: 0 },
    stats: { directDamage: 60, splashDamage: 40, splashRadius: 4.5, mgDamage: 7 },
    vfx: {
      burst: (p, s) => calls.bursts.push({ p, s }),
      hitSpark: (p) => calls.sparks.push(p),
      trail: () => {},
      tracer: () => {},
      muzzleFlash: () => {},
      casing: () => {}
    },
    arenaRadius: CFG.arena.radius,
    tracerColor: 0xff00ff,
    raycast: () => null,
    raycastRocks: () => null,
    damage: (e, amount, opts) => { calls.damage.push({ e, amount, opts }); e.hp -= amount; return e.hp <= 0; },
    knockback: (e, dx, dz, imp) => calls.knockback.push({ e, dx, dz, imp }),
    damageProp: (o) => { o.alive = false; return true; },
    barrelBlast: (x, z) => { calls.props++; return true; },
    noteHit: () => { calls.noteHit++; },
    hurtPlayer: (n, x, z) => calls.hurtPlayer.push({ n, x, z }),
    knockPlayer: () => {},
    trauma: (n) => calls.trauma.push(n),
    sfx: (name) => calls.sfx.push(name),
    queueBarrel: (o, t) => calls.queue.push({ o, t })
  };
  return Object.assign(ctx, over);
}

test("stepShell 空场推进：按弹速前进", () => {
  const ctx = baseCtx();
  const s = { x: 0, y: 1.45, z: 0, dx: 0, dz: 1, px: 0, pz: 0, first: true, life: 1.6, scored: false };
  const r = stepShell(s, 1 / 60, ctx);
  assert.equal(r.impact, false);
  // 首帧从车体中心 (0,0) 扫到 85/60，所以第一次推进就在 1.4167
  assert.ok(Math.abs(s.z - CFG.cannon.speed / 60) < 1e-9);
  assert.equal(s.first, false);
});

test("stepShell 命中正前方敌人：返回 enemy 与命中点", () => {
  const ctx = baseCtx();
  const e = enemy(0, 5);
  ctx.enemies = [e];
  const s = { x: 0, y: 1.45, z: 0, dx: 0, dz: 1, px: 0, pz: 0, first: true, life: 1.6, scored: false };
  let r = null;
  for (let i = 0; i < 100 && !r; i++) {
    const q = stepShell(s, 1 / 60, ctx);
    if (q.impact) r = q;
  }
  assert.ok(r, "应该命中");
  assert.equal(r.kind, "enemy");
  assert.equal(r.target, e);
  // 命中点取的是线段上离敌最近的参数点，落在敌圆内即可
  assert.ok(r.z > 5 - e.r - CFG.cannon.radius && r.z <= 5 + e.r);
});

test("stepShell 岩石优先于更远的敌人", () => {
  const ctx = baseCtx();
  const rock = { x: 0, z: 4, r: 1.5, kind: "rock", alive: true };
  ctx.enemies = [enemy(0, 12)];
  ctx.raycast = () => ({ obstacle: rock, t: 0.3 });
  const s = { x: 0, y: 1.45, z: 0, dx: 0, dz: 1, px: 0, pz: 0, first: true, life: 1.6, scored: false };
  const r = stepShell(s, 1 / 60, ctx);
  assert.equal(r.kind, "rock");
});

test("shellImpact：直接命中只吃直接伤害，波及的其他敌人吃溅射并击退", () => {
  const ctx = baseCtx();
  const target = enemy(0, 5);
  const near = enemy(2.5, 5);
  const far = enemy(40, 40);
  ctx.enemies = [target, near, far];
  const s = { scored: false };
  const hit = shellImpact(s, 0, 1.45, 5, "enemy", target, ctx);
  assert.equal(hit, true);
  const direct = ctx.calls.damage.find((c) => c.e === target);
  assert.equal(direct.amount, 60);
  const splash = ctx.calls.damage.find((c) => c.e === near);
  assert.ok(splash && splash.amount > 0 && splash.amount < 40);
  assert.equal(ctx.calls.damage.some((c) => c.e === far), false);
  assert.ok(ctx.calls.knockback.some((c) => c.e === near));
  assert.equal(ctx.calls.noteHit, 1);
  assert.ok(ctx.calls.sfx.includes("explode"));
});

test("shellImpact：同一发炮弹只计一次命中", () => {
  const ctx = baseCtx();
  const target = enemy(0, 5);
  ctx.enemies = [target];
  const s = { scored: true };
  shellImpact(s, 0, 1.45, 5, "enemy", target, ctx);
  assert.equal(ctx.calls.noteHit, 0);
});

test("barrelBlast：范围伤害、玩家受伤、连锁引爆附近油桶", () => {
  const ctx = baseCtx();
  ctx.enemies = [enemy(2, 0), enemy(20, 0)];
  ctx.props = [{ x: 1, z: 1, kind: "barrel", alive: true }, { x: 30, z: 0, kind: "barrel", alive: true }];
  ctx.playerPos = { x: 0, z: 2 };
  const hit = barrelBlast(0, 0, ctx);
  assert.equal(hit, true);
  assert.ok(ctx.calls.damage.some((c) => c.e.x === 2));
  assert.equal(ctx.calls.damage.some((c) => c.e.x === 20), false);
  assert.equal(ctx.calls.hurtPlayer.length, 1);
  assert.equal(ctx.calls.queue.length, 1);
  assert.equal(ctx.calls.queue[0].t, 0.16);
  assert.ok(ctx.calls.sfx.includes("explodeBig"));
});

test("stepBullet：岩石阻挡", () => {
  const ctx = baseCtx();
  ctx.raycastRocks = () => ({ t: 0.5, obstacle: { kind: "rock" } });
  const b = { x: 0, y: 1.2, z: 0, vx: 0, vy: 0, vz: 10, damage: 5, blast: 0, life: 3, size: 0.17, len: 1.1 };
  assert.equal(stepBullet(b, 0.1, ctx), true);
  assert.equal(ctx.calls.hurtPlayer.length, 0);
  assert.equal(ctx.calls.sparks.length, 1);
});

test("stepBullet：命中玩家（高度低于 2.5）", () => {
  const ctx = baseCtx();
  const b = { x: 0, y: 1.2, z: 1.0, vx: 0, vy: 0, vz: -10, damage: 5, blast: 0, life: 3, size: 0.17, len: 1.1 };
  assert.equal(stepBullet(b, 0.1, ctx), true);
  assert.equal(ctx.calls.hurtPlayer.length, 1);
  assert.equal(ctx.calls.hurtPlayer[0].n, 5);
});

test("stepBullet：爆炸弹按落点范围伤害", () => {
  const ctx = baseCtx();
  const b = { x: 0, y: 1.6, z: 3, vx: 0, vy: -12, vz: 0, damage: 20, blast: 3.5, life: 3, size: 0.34, len: 1.5 };
  let done = false;
  for (let i = 0; i < 60 && !done; i++) done = stepBullet(b, 1 / 60, ctx);
  assert.equal(done, true);
  assert.ok(ctx.calls.hurtPlayer.length <= 1);
  assert.ok(ctx.calls.bursts.length >= 1);
});

test("stepMortar：飞行中不结算，落地才伤害", () => {
  const ctx = baseCtx();
  const m = { x0: 0, y0: 2.6, z0: 0, tx: 0, tz: 2, t: 0, flight: 1.6, r: 3.5, damage: 22 };
  assert.equal(stepMortar(m, 0.8, ctx), false);
  assert.equal(ctx.calls.hurtPlayer.length, 0);
  assert.equal(stepMortar(m, 0.9, ctx), true);
  assert.equal(ctx.calls.hurtPlayer.length, 1);
  assert.ok(ctx.calls.hurtPlayer[0].n > 0 && ctx.calls.hurtPlayer[0].n < 22);
});
