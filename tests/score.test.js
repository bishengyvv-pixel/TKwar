import test from "node:test";
import assert from "node:assert/strict";
import { Score } from "../src/game/score.js";

test("击杀按连击倍率计分（本次击杀计入连击）", () => {
  const s = new Score();
  s.addKill(100);
  assert.equal(s.combo, 1);
  assert.equal(s.value, 105);
  s.addKill(100);
  assert.equal(s.value, 215);
});

test("连击倍率上限 ×3", () => {
  const s = new Score();
  for (let i = 0; i < 60; i++) s.addKill(10);
  assert.equal(s.multiplier, 3);
});

test("3.5 秒不击杀连击归零", () => {
  const s = new Score();
  s.addKill(50);
  s.update(3.4);
  assert.equal(s.combo, 1);
  s.update(0.2);
  assert.equal(s.combo, 0);
  s.addKill(50);
  s.update(1);
  s.addKill(50);
  assert.equal(s.combo, 2);
});

test("清波奖励与无伤奖励", () => {
  const s = new Score();
  s.addWaveClear(3, false);
  assert.equal(s.value, 300);
  s.addWaveClear(4, true);
  assert.equal(s.value, 300 + 400 + 600);
});

test("命中率", () => {
  const s = new Score();
  s.noteShot(); s.noteShot(); s.noteHit();
  assert.equal(s.accuracy, 0.5);
  assert.equal(new Score().accuracy, 0);
});
