import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { upgradeSnapshots } from "./snapshots.mjs";

const golden = JSON.parse(readFileSync(new URL("./upgrades.json", import.meta.url), "utf8"));

test("12 种升级升满后的数值与重构基线一致", () => {
  assert.deepEqual(upgradeSnapshots().result, golden.result);
});

test("固定种子下的三选一顺序与重构基线一致", () => {
  assert.deepEqual(upgradeSnapshots().rolls, golden.rolls);
});
