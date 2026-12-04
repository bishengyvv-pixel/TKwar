import test from "node:test";
import assert from "node:assert/strict";
import { splashDamage, enemyScale } from "../src/sim/combat/damage.js";

test("爆炸伤害中心为满值、边缘 30%、圈外为 0", () => {
  assert.equal(splashDamage(40, 0, 4.5), 40);
  assert.ok(Math.abs(splashDamage(40, 4.5, 4.5) - 12) < 1e-9);
  assert.equal(splashDamage(40, 4.6, 4.5), 0);
});

test("敌人倍率随波数增长", () => {
  assert.deepEqual(enemyScale(1), { hp: 1, dmg: 1 });
  assert.ok(Math.abs(enemyScale(5).hp - 1.56) < 1e-9);
  assert.ok(Math.abs(enemyScale(5).dmg - 1.24) < 1e-9);
});
