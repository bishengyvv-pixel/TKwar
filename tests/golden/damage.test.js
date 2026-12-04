import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { damageSnapshots } from "./snapshots.mjs";

const golden = JSON.parse(readFileSync(new URL("./damage.json", import.meta.url), "utf8"));

test("爆炸衰减与敌人波次倍率与重构基线一致", () => {
  assert.deepEqual(damageSnapshots(), { splash: golden.splash, scales: golden.scales });
});
