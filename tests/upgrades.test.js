import test from "node:test";
import assert from "node:assert/strict";
import { UPGRADES, makePlayerStats, rollChoices, applyUpgrade } from "../src/game/upgrades.js";
import { makeRng } from "../src/core/rng.js";
import { CFG } from "../src/config.js";

test("候选互不相同且未满级", () => {
  const levels = Object.fromEntries(UPGRADES.map((u) => [u.id, 0]));
  const ids = rollChoices(levels, makeRng(5));
  assert.equal(ids.length, 3);
  assert.equal(new Set(ids).size, 3);
  for (const id of ids) assert.ok(levels[id] < UPGRADES.find((u) => u.id === id).max);
});

test("全部满级时给紧急维修", () => {
  const levels = Object.fromEntries(UPGRADES.map((u) => [u.id, u.max]));
  assert.deepEqual(rollChoices(levels, makeRng(5)), ["emergency"]);
});

test("快速装填逐级叠乘", () => {
  const p = { hp: CFG.player.maxHp, stats: makePlayerStats(), levels: {} };
  for (let i = 0; i < 5; i++) applyUpgrade(p, "loader");
  assert.ok(Math.abs(p.stats.reload - CFG.cannon.reload * Math.pow(CFG.upgrades.loaderMul, 5)) < 1e-9);
});

test("复合装甲提高上限并修复", () => {
  const p = { hp: 50, stats: makePlayerStats(), levels: {} };
  applyUpgrade(p, "armor");
  assert.equal(p.stats.maxHp, CFG.player.maxHp + CFG.upgrades.armorHp);
  assert.equal(p.hp, 50 + CFG.upgrades.armorHp);
});

test("护盾、连锁爆炸与战地回收数值表", () => {
  const p = { hp: 100, stats: makePlayerStats(), levels: {} };
  applyUpgrade(p, "shield");
  assert.equal(p.stats.shieldCooldown, 14);
  for (let i = 0; i < 3; i++) applyUpgrade(p, "chain");
  assert.deepEqual([p.stats.chainDamage, p.stats.chainRadius], [45, 6]);
  for (let i = 0; i < 2; i++) applyUpgrade(p, "scavenger");
  assert.equal(p.stats.killHeal, 2);
});

test("已满级的升级不能再应用", () => {
  const p = { hp: 100, stats: makePlayerStats(), levels: {} };
  for (let i = 0; i < 5; i++) applyUpgrade(p, "armor");
  applyUpgrade(p, "armor");
  assert.equal(p.stats.maxHp, CFG.player.maxHp + 5 * CFG.upgrades.armorHp);
});
