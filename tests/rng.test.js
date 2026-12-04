import test from "node:test";
import assert from "node:assert/strict";
import { makeRng } from "../src/core/rng.js";

test("同种子产生相同序列", () => {
  const a = makeRng(42), b = makeRng(42);
  const seqA = [a.next(), a.next(), a.next()];
  const seqB = [b.next(), b.next(), b.next()];
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, [makeRng(7).next(), makeRng(7).next(), makeRng(7).next()]);
});

test("range 与 int 落在边界内", () => {
  const r = makeRng(1);
  for (let i = 0; i < 200; i++) {
    const v = r.range(5, 9);
    assert.ok(v >= 5 && v < 9);
    const k = r.int(0, 3);
    assert.ok(Number.isInteger(k) && k >= 0 && k <= 3);
  }
});

test("shuffle 不改变元素集合", () => {
  const out = makeRng(3).shuffle([1, 2, 3, 4, 5]);
  assert.deepEqual(out.slice().sort(), [1, 2, 3, 4, 5]);
});
