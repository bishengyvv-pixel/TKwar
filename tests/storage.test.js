import test from "node:test";
import assert from "node:assert/strict";
import { loadSave, writeSave } from "../src/game/storage.js";

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test("读写往返", () => {
  const s = memStorage();
  writeSave(s, { highScore: 1234, bestWave: 9, muted: true });
  assert.deepEqual(loadSave(s), { highScore: 1234, bestWave: 9, muted: true });
});

test("空存档与损坏存档返回默认值", () => {
  assert.deepEqual(loadSave(memStorage()), { highScore: 0, bestWave: 0, muted: false });
  const s = memStorage();
  s.setItem("sandsea-save", "{bad json");
  assert.deepEqual(loadSave(s), { highScore: 0, bestWave: 0, muted: false });
});

test("存储抛错时回退默认值且不抛出", () => {
  const broken = {
    getItem() { throw new Error("denied"); },
    setItem() { throw new Error("denied"); }
  };
  assert.deepEqual(loadSave(broken), { highScore: 0, bestWave: 0, muted: false });
  assert.doesNotThrow(() => writeSave(broken, { highScore: 1, bestWave: 1, muted: false }));
});
