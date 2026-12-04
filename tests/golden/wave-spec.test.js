import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { waveSnapshots } from "./snapshots.mjs";

const golden = JSON.parse(readFileSync(new URL("./wave-spec.json", import.meta.url), "utf8"));

test("waveSpec 1–15 波与重构基线一致", () => {
  assert.deepEqual(waveSnapshots().waves, golden.waves);
});

test("同屏上限与刷怪间隔与重构基线一致", () => {
  const actual = waveSnapshots();
  assert.deepEqual(actual.caps, golden.caps);
  assert.deepEqual(actual.intervals, golden.intervals);
});
