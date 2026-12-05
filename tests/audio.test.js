import test from "node:test";
import assert from "node:assert/strict";
import {
  SAMPLE_MAP,
  SAMPLE_ORDER,
  ENGINE_LOOPS,
  TRACK_LOOPS,
  TOTAL_VOICES,
  pickVariant
} from "../src/core/audio/sample-map.js";
import { SOUNDS } from "../src/core/audio/recipes.js";
import { dataUrlToBuffer } from "../src/core/audio/base64.js";
import { engineWeights, engineStage } from "../src/core/audio/engine.js";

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
    for (const layer of ev.layers || []) {
      for (const id of layer.ids) assert.ok(ids.has(id), `解码顺序缺少叠层 ${id}`);
    }
  }
  for (const seg of ENGINE_LOOPS) assert.ok(ids.has(seg.id), `解码顺序缺少引擎段 ${seg.id}`);
  for (const id of Object.values(TRACK_LOOPS)) assert.ok(ids.has(id), `解码顺序缺少履带层 ${id}`);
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

test("引擎循环：三段 upTo 递增，末段覆盖满速", () => {
  assert.equal(ENGINE_LOOPS.length, 3);
  for (let i = 1; i < ENGINE_LOOPS.length; i++) {
    assert.ok(ENGINE_LOOPS[i].upTo > ENGINE_LOOPS[i - 1].upTo, "upTo 必须递增");
  }
  assert.equal(ENGINE_LOOPS[ENGINE_LOOPS.length - 1].upTo, 1);
  assert.deepEqual(ENGINE_LOOPS.map((s) => s.id), ["tiger_idle", "tiger_rpm66", "tiger_rpm99"]);
});

test("引擎循环：三段权重随时间连续、任意速度下和为 1", () => {
  for (const r of [0, 0.1, 0.2, 0.4, 0.5, 0.6, 0.75, 0.9, 1]) {
    const w = engineWeights(r);
    const sum = w.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-6, `r=${r} 权重和应为 1，实际 ${sum}`);
    for (const v of w) assert.ok(v >= 0 && v <= 1, `r=${r} 权重越界`);
  }
  // 段边界上不应同时有两个满权重
  assert.deepEqual(engineWeights(0), [1, 0, 0]);
  assert.deepEqual(engineWeights(0.4), [0, 1, 0]);
  assert.deepEqual(engineWeights(0.75), [0, 0, 1]);
  assert.deepEqual(engineWeights(1), [0, 0, 1]);
});

test("引擎循环：主段判定随速度切换", () => {
  assert.equal(engineStage(0.1), 0);
  assert.equal(engineStage(0.4), 1);
  assert.equal(engineStage(0.5), 1);
  assert.equal(engineStage(0.6), 2);
  assert.equal(engineStage(0.8), 2);
  assert.equal(engineStage(1), 2);
});

test("履带两层：move 与 scrape 都登记在解码顺序里", () => {
  assert.equal(TRACK_LOOPS.move, "tiger_tracks");
  assert.equal(TRACK_LOOPS.scrape, "tiger_tracks_scrape");
  assert.ok(SAMPLE_ORDER.includes(TRACK_LOOPS.move));
  assert.ok(SAMPLE_ORDER.includes(TRACK_LOOPS.scrape));
});

test("主炮叠层：id 都在解码顺序里，增益只能减不能加", () => {
  const layers = SAMPLE_MAP.cannon.layers || [];
  assert.ok(layers.length >= 2, "主炮至少要有击发瞬态 + 低频两层");
  for (const layer of layers) {
    assert.ok(layer.ids.length > 0, "叠层缺少 id");
    assert.ok(layer.gain <= 0, "叠层不能比主声部更响");
    for (const id of layer.ids) assert.ok(SAMPLE_ORDER.includes(id), `解码顺序缺少叠层 ${id}`);
    if (layer.delay !== undefined) assert.ok(layer.delay >= 0 && layer.delay <= 0.05, "叠层延迟过大");
  }
  const near = layers.find((l) => l.nearOnly);
  assert.ok(near, "应有一层是近机位专属（车内炮声）");
});

test("主炮三变体：权重与解码顺序一致（防漏拷）", () => {
  const cannon = SAMPLE_MAP.cannon;
  assert.equal(cannon.ids.length, 3);
  assert.deepEqual(cannon.weights, [0.4, 0.35, 0.25]);
  for (const id of cannon.ids) assert.ok(SAMPLE_ORDER.includes(id), `解码顺序缺少 ${id}`);
  // 权重区间映射：0 → 第一个，0.4 → 第二个，0.75 之后 → 第三个
  assert.equal(pickVariant(cannon, () => 0.05), "tiger_fire_1");
  assert.equal(pickVariant(cannon, () => 0.5), "tiger_fire_2");
  assert.equal(pickVariant(cannon, () => 0.9), "tiger_fire_4");
});
test("主炮变体分布：40/35/25 与权重一致（±3%）", () => {
  const cannon = SAMPLE_MAP.cannon;
  let s = 20261205;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const count = { tiger_fire_1: 0, tiger_fire_2: 0, tiger_fire_4: 0 };
  const N = 10000;
  for (let i = 0; i < N; i++) count[pickVariant(cannon, rand)]++;
  const want = { tiger_fire_1: 0.4, tiger_fire_2: 0.35, tiger_fire_4: 0.25 };
  for (const [id, w] of Object.entries(want)) {
    const got = count[id] / N;
    assert.ok(Math.abs(got - w) < 0.03, `${id} 实际 ${(got * 100).toFixed(1)}%，期望 ${(w * 100).toFixed(0)}%`);
  }
});