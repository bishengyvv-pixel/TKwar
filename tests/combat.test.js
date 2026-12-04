import { test } from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../src/config.js";
import { damage, blast, knockback } from "../src/sim/combat/hit.js";
import { killEnemy } from "../src/sim/combat/kill.js";

function makePlayer(stats = {}) {
  const p = {
    pos: { x: 0, z: 0 },
    alive: true,
    stats: { killHeal: 0, chainLevel: 0, chainRadius: 5, chainDamage: 30, ...stats },
    healed: 0,
    heal(n) {
      const h = Math.min(n, 100 - p.hp);
      p.hp += h;
      p.healed += h;
      return h;
    },
    hp: 100
  };
  return p;
}

function makeEnemy(type = "buggy", over = {}) {
  return Object.assign({
    type,
    alive: true,
    x: 0,
    y: 0,
    z: 0,
    r: 1,
    hp: 50,
    tier: 1,
    flash: 0,
    selfDestruct: false,
    kx: 0,
    kz: 0,
    dmgMul: 1,
    model: { name: type },
    boss: { phase: "volley", hit: false },
    def: { score: 120 }
  }, over);
}

function makeCtx(over = {}) {
  const calls = { floatText: [], burst: [], sfx: [], trauma: [], removed: [], wrecked: [], deferred: [], blasts: [], kills: [], drops: [] };
  const score = { value: 0, addKill(points) { this.value += points; calls.added = points; } };
  const ctx = {
    calls,
    player: makePlayer(),
    score,
    vfx: {
      floatText: (...a) => calls.floatText.push(a),
      burst: (...a) => calls.burst.push(a)
    },
    pickups: { dropFrom: (e) => calls.drops.push(e) },
    hurtPlayer: () => {},
    trauma: (n) => calls.trauma.push(n),
    sfx: (n) => calls.sfx.push(n),
    removeModel: (m) => calls.removed.push(m),
    wreck: (e) => calls.wrecked.push(e),
    markDead: () => { calls.dead = true; },
    defer: (t, fn) => calls.deferred.push({ t, fn }),
    kill: (e, opts) => calls.kills.push({ e, opts }),
    blast: (x, z, r, d, depth, exclude) => calls.blasts.push({ x, z, r, d, depth, exclude }),
    damage: (e, amount, opts) => damage(e, amount, opts, ctx)
  };
  return Object.assign(ctx, over);
}

test("damage：扣血、闪白、飘字，未死返回 false", () => {
  const ctx = makeCtx();
  const e = makeEnemy();
  const dead = damage(e, 20, {}, ctx);
  assert.equal(e.hp, 30);
  assert.equal(e.flash, 0.09);
  assert.equal(dead, false);
  assert.equal(ctx.calls.floatText.length, 1);
  assert.equal(ctx.calls.floatText[0][2], "dmg");
  assert.deepEqual(ctx.calls.sfx, ["hit"]);
});

test("damage：伤害 ≥40 用大号飘字，致死调用 kill", () => {
  const ctx = makeCtx();
  const e = makeEnemy("drone", { hp: 10, def: { score: 50 } });
  const dead = damage(e, 60, {}, ctx);
  assert.equal(dead, true);
  assert.equal(ctx.calls.floatText[0][2], "big");
  assert.equal(ctx.calls.kills.length, 1);
});

test("blast：按距离衰减，跳过 exclude 和已死目标", () => {
  const ctx = makeCtx();
  const near = makeEnemy("drone", { x: 1, z: 0, hp: 500, def: { score: 50 } });
  const far = makeEnemy("drone", { x: 4, z: 0, hp: 500, def: { score: 50 } });
  const skipped = makeEnemy("drone", { x: 1, z: 0, hp: 500 });
  const dead = makeEnemy("drone", { x: 1, z: 0, hp: 500, alive: false });
  blast([near, far, skipped, dead], 0, 0, CFG.arena.barrelBlastRadius, 100, 0, skipped, ctx);
  assert.ok(near.hp < 500, "近处敌人应受伤");
  assert.ok(far.hp < 500, "范围内敌人应受伤");
  assert.ok(500 - far.hp < 500 - near.hp, "远处伤害应更小");
  assert.equal(skipped.hp, 500, "exclude 不应受伤");
  assert.equal(dead.hp, 500, "已死目标不再受伤");
});

test("knockback： Boss / 迫击炮 / 普通敌人的权重不同", () => {
  const boss = makeEnemy("boss");
  const mortar = makeEnemy("mortar");
  const buggy = makeEnemy("buggy");
  knockback(boss, 1, 0, 10);
  knockback(mortar, 1, 0, 10);
  knockback(buggy, 1, 0, 10);
  assert.equal(boss.kx, 1);
  assert.equal(mortar.kx, 0);
  assert.equal(buggy.kx, 10);
});

test("killEnemy：普通击杀得分、掉落、留下黑灰残骸", () => {
  const ctx = makeCtx();
  const e = makeEnemy("buggy", { def: { score: 120 } });
  killEnemy(e, {}, ctx);
  assert.equal(e.alive, false);
  assert.equal(ctx.calls.dead, true);
  assert.equal(ctx.calls.wrecked.length, 1);
  assert.equal(ctx.calls.removed.length, 0, "模型不立即移出，交给残骸托管");
  assert.equal(ctx.score.value, 120);
  assert.equal(ctx.calls.drops.length, 1);
});

test("killEnemy：自毁的敌人不给分", () => {
  const ctx = makeCtx();
  const e = makeEnemy("kamikaze", { selfDestruct: true, def: { score: 90, blastRadius: 5, deathBlastDamage: 40 } });
  killEnemy(e, {}, ctx);
  assert.equal(ctx.score.value, 0);
  assert.equal(ctx.calls.drops.length, 0);
  assert.equal(ctx.calls.blasts.length, 1, "自爆车阵亡应炸周围敌人");
  assert.equal(ctx.calls.blasts[0].d, 40);
});

test("killEnemy：Boss 按阶计分，残骸停留更久且无递延爆炸", () => {
  const ctx = makeCtx();
  const e = makeEnemy("boss", { tier: 2, def: { score: 2000 } });
  killEnemy(e, {}, ctx);
  assert.equal(ctx.score.value, 4000);
  assert.equal(ctx.calls.wrecked.length, 1);
  assert.equal(ctx.calls.deferred.length, 0, "死亡动画改为残骸燃烧，不再分四段爆炸");
  assert.equal(e.boss.phase, "dead");
});

test("killEnemy：连锁爆炸只在有等级、可连锁且未超深度时触发", () => {
  const ctx = makeCtx();
  ctx.player.stats.chainLevel = 1;
  ctx.player.stats.chainRadius = 4;
  ctx.player.stats.chainDamage = 25;
  const chainable = makeEnemy("drone", { def: { score: 50 } });
  killEnemy(chainable, { depth: 0 }, ctx);
  assert.equal(ctx.calls.blasts.length, 1);
  assert.equal(ctx.calls.blasts[0].r, 4);

  const tooDeep = makeEnemy("drone", { def: { score: 50 } });
  killEnemy(tooDeep, { depth: CFG.upgrades.chainMaxDepth }, ctx);
  assert.equal(ctx.calls.blasts.length, 1, "超过深度不应再连锁");

  const notChainable = makeEnemy("kamikaze", { def: { score: 90, blastRadius: 5, deathBlastDamage: 40 } });
  killEnemy(notChainable, { depth: 0 }, ctx);
  assert.equal(ctx.calls.blasts.length, 2);
});

test("killEnemy：战地回收回血并飘治疗数字", () => {
  const ctx = makeCtx();
  ctx.player.stats.killHeal = 3;
  ctx.player.hp = 50;
  const e = makeEnemy("drone", { def: { score: 50 } });
  killEnemy(e, {}, ctx);
  assert.equal(ctx.player.hp, 53);
  const healText = ctx.calls.floatText.find((c) => c[2] === "heal");
  assert.ok(healText, "应出现治疗飘字");
});
