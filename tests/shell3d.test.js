import test from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../src/config.js";
import { stepShell, shellImpact } from "../src/sim/projectiles/shell.js";

const C = CFG.cannon;
const MUZZLE = CFG.player.muzzleY;
const DT = 1 / 60;

function baseCtx(over = {}) {
  const calls = { damage: [], knockback: [], bursts: [], spikes: [], noteHit: 0, sfx: [] };
  const ctx = {
    calls,
    enemies: [],
    player: { pos: { x: 0, z: 0 }, radius: 1.7, alive: true },
    playerPos: { x: 0, z: 0 },
    stats: { directDamage: 60, splashDamage: 40, splashRadius: 4.5 },
    vfx: {
      burst: (p, s) => calls.bursts.push({ p, s }),
      hitSpark: (p) => calls.spikes.push(p)
    },
    arenaRadius: CFG.arena.radius,
    raycast: () => null,
    damage: (e, amount, opts) => { calls.damage.push({ e, amount, opts }); e.hp -= amount; return e.hp <= 0; },
    knockback: (e, dx, dz, imp) => calls.knockback.push({ dx, dz, imp }),
    damageProp: (o) => { o.alive = false; return true; },
    barrelBlast: () => false,
    noteHit: () => { calls.noteHit++; },
    trauma: () => {},
    sfx: (name) => calls.sfx.push(name)
  };
  return Object.assign(ctx, over);
}

function shell(over = {}) {
  return Object.assign(
    { x: 0, y: MUZZLE, z: 0, dx: 0, dy: 0, dz: 1, px: 0, py: MUZZLE, pz: 0, first: true, life: C.life, scored: false },
    over
  );
}

function drone(x, z, y = 1.6) {
  return { x, z, r: 0.9, alive: true, hp: 22, type: "drone", y0: y - 0.6, y1: y + 0.6 };
}

test("水平弹穿过无人机高度带：命中", () => {
  const ctx = baseCtx();
  ctx.enemies = [drone(0, 20)];
  const s = shell();
  let r = stepShell(s, DT, ctx);
  for (let i = 0; i < 20 && !r.impact; i++) r = stepShell(s, DT, ctx);
  assert.equal(r.impact, true);
  assert.equal(r.kind, "enemy");
});

test("炮弹从无人机头顶飞过：高度带不匹配则不命中", () => {
  const ctx = baseCtx();
  // 目标在 20 单位外、悬停 6 米高，炮弹沿 20° 上扬仍在 7 米
  ctx.enemies = [{ x: 0, z: 20, r: 0.9, alive: true, hp: 22, type: "drone", y0: 5.4, y1: 6.6 }];
  const s = shell({ dy: 0.5, dz: 0.866 });
  let r = stepShell(s, DT, ctx);
  for (let i = 0; i < 90 && !r.impact; i++) r = stepShell(s, DT, ctx);
  assert.equal(r.impact, true);
  assert.equal(r.kind, null, "越过目标后靠出界/寿命结束");
});

test("越过矮障碍：yAt 高于 top 时 raycast 放行", () => {
  const crate = { kind: "crate", x: 0, z: 6, r: 1, top: 1.6, alive: true };
  const ctx = baseCtx({
    raycast: (ax, az, bx, bz, radius, rocksOnly, yAt) => {
      const t = 0.35; // 简化：线段中段碰到木箱
      if (yAt && yAt(t) > crate.top) return null;
      return { obstacle: crate, t };
    }
  });
  const s = shell({ dy: 0.35, dz: Math.cos(0.35) });
  const r = stepShell(s, DT, ctx);
  assert.equal(r.impact, false, "高抛越过木箱");
  // 水平弹则被挡住
  const s2 = shell();
  const r2 = stepShell(s2, DT, ctx);
  assert.equal(r2.impact, true);
  assert.equal(r2.kind, "crate");
});

test("压炮触地：在落点结算，y 固定为 groundY", () => {
  const ctx = baseCtx();
  const s = shell({ dy: -0.6, dz: Math.cos(0.6) });
  let r = stepShell(s, DT, ctx);
  for (let i = 0; i < 10 && !r.impact; i++) r = stepShell(s, DT, ctx);
  assert.equal(r.impact, true);
  assert.equal(r.kind, "ground");
  assert.equal(r.y, C.groundY);
  assert.ok(r.z > 0);
});

test("触地爆炸只给溅射、不给直接伤害", () => {
  const ctx = baseCtx();
  const e = drone(2, 3);
  ctx.enemies = [e];
  const s = shell();
  const hit = shellImpact(s, 2, C.groundY, 3, "ground", null, ctx);
  assert.equal(hit, true);
  assert.equal(ctx.calls.damage.length, 1);
  assert.equal(ctx.calls.damage[0].opts.direct, undefined, "触地不算直接命中");
  assert.ok(ctx.calls.damage[0].amount > 0);
});

test("直接命中仍只吃直接伤害，其他敌人吃溅射", () => {
  const ctx = baseCtx();
  const a = drone(0, 5);
  const b = drone(1.5, 5);
  ctx.enemies = [a, b];
  const s = shell();
  shellImpact(s, 0, MUZZLE, 5, "enemy", a, ctx);
  assert.equal(ctx.calls.damage.length, 2);
  assert.equal(ctx.calls.damage[0].opts.direct, true);
  assert.equal(ctx.calls.damage[0].amount, 60);
  assert.ok(ctx.calls.damage[1].amount > 0 && ctx.calls.damage[1].amount < 60);
});
