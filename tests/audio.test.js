import test from "node:test";
import assert from "node:assert/strict";
import {
  SAMPLE_MAP,
  SAMPLE_ORDER,
  LOOP_SAMPLES,
  TOTAL_VOICES,
  pickVariant
} from "../src/core/audio/sample-map.js";
import { SOUNDS } from "../src/core/audio/recipes.js";
import { dataUrlToBuffer } from "../src/core/audio/base64.js";

test("音效映射：每条采样的 id、增益、速率、并发都合法", () => {
  for (const [name, ev] of Object.entries(SAMPLE_MAP)) {
    assert.ok(Array.isArray(ev.ids) && ev.ids.length > 0, `${name} 缺少采样 id`);
    assert.equal(new Set(ev.ids).size, ev.ids.length, `${name} 采样 id 重复`);
    if (ev.weights) {
      assert.equal(ev.weights.length, ev.ids.length, `${name} 权重数量不匹配`);
      const sum = ev.weights.reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(sum - 1) < 1e-6, `${name} 权重之和应为 1`);
    }
    assert.ok(ev.gain >= -12 && ev.gain <= 8, `${name} 增益超出合理范围`);
    assert.ok(ev.rate[0] > 0.5 && ev.rate[0] <= ev.rate[1] && ev.rate[1] <= 1.6, `${name} 速率范围不合法`);
    assert.ok(ev.voices >= 1 && ev.voices <= 8, `${name} 并发上限不合法`);
    assert.ok(ev.gap > 0 && ev.gap <= 0.5, `${name} 最小间隔不合法`);
  }
});

test("音效映射：采样事件都必须有合成兜底（或显式声明不要）", () => {
  for (const [name, ev] of Object.entries(SAMPLE_MAP)) {
    const hasSynth = typeof SOUNDS[name] === "function";
    assert.ok(hasSynth || ev.synth === false, `${name} 既没有采样兜底也没有合成音`);
  }
});

test("音效映射：解码顺序覆盖全部采样与循环层", () => {
  const ids = new Set(SAMPLE_ORDER);
  assert.equal(ids.size, SAMPLE_ORDER.length, "解码顺序里有重复 id");
  for (const ev of Object.values(SAMPLE_MAP)) {
    for (const id of ev.ids) assert.ok(ids.has(id), `解码顺序缺少 ${id}`);
  }
  for (const id of Object.values(LOOP_SAMPLES)) assert.ok(ids.has(id), `解码顺序缺少循环层 ${id}`);
});

test("音效映射：变体按权重挑选，单变体直接返回", () => {
  const cannon = SAMPLE_MAP.cannon;
  assert.equal(pickVariant(cannon, () => 0), cannon.ids[0]);
  assert.equal(pickVariant(cannon, () => 0.999), cannon.ids[cannon.ids.length - 1]);
  const hit = SAMPLE_MAP.hit;
  assert.equal(pickVariant(hit, () => 0.5), "hit_metal");
});

test("音效映射：总声部上限为 24", () => {
  assert.equal(TOTAL_VOICES, 24);
});

test("dataUrlToBuffer：解析 base64 负载", () => {
  const text = "sandsea";
  const url = `data:audio/ogg;base64,${Buffer.from(text).toString("base64")}`;
  const buf = dataUrlToBuffer(url);
  assert.ok(buf instanceof ArrayBuffer);
  assert.equal(Buffer.from(buf).toString("utf8"), text);
  assert.equal(dataUrlToBuffer("data:audio/ogg;base64,@@@not-base64@@@"), null);
  assert.equal(dataUrlToBuffer(null), null);
});
