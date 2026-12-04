// 事件 → 采样映射表（纯数据，可单测）：增益、随机速率、变体权重、并发上限与最小间隔。
// 没有出现在这里的 13 个事件继续用 recipes.js 的实时合成。
export const SAMPLE_MAP = {
  cannon: {
    ids: ["cannon_01", "cannon_02"],
    weights: [0.8, 0.2],
    gain: 0,
    rate: [0.96, 1.04],
    gap: 0.05,
    voices: 3
  },
  mg: {
    ids: ["mg_01", "mg_02"],
    weights: [0.5, 0.5],
    gain: -3,
    rate: [0.94, 1.06],
    gap: 0.045,
    voices: 4
  },
  hit: {
    ids: ["hit_metal"],
    gain: -4,
    rate: [0.9, 1.15],
    gap: 0.05,
    voices: 4
  },
  explode: {
    ids: ["explosion_small"],
    gain: -2,
    rate: [0.95, 1.08],
    gap: 0.05,
    voices: 3
  },
  explodeBig: {
    ids: ["explosion_big"],
    gain: 6,
    rate: [0.9, 1.0],
    gap: 0.12,
    voices: 2
  },
  casing: {
    ids: ["casing"],
    gain: -10,
    rate: [0.95, 1.1],
    gap: 0.15,
    voices: 2,
    synth: false
  }
};

// 循环层（引擎、履带）单独管理，不参与 play() 的一次性声部。
export const LOOP_SAMPLES = {
  engine: "engine_loop",
  track: "track_loop"
};

// 解码顺序：常用的一次性音在前，循环层在后，启动时更快有声音。
export const SAMPLE_ORDER = [
  "cannon_01",
  "cannon_02",
  "mg_01",
  "mg_02",
  "hit_metal",
  "explosion_small",
  "explosion_big",
  "casing",
  "engine_loop",
  "track_loop"
];

// 同时存活的采样声部总上限，防止极端连发时累积节点。
export const TOTAL_VOICES = 24;

// 按权重挑一个变体 id。
export function pickVariant(ev, rand = Math.random) {
  const ids = ev.ids;
  if (ids.length === 1) return ids[0];
  const weights = ev.weights || ids.map(() => 1 / ids.length);
  let total = 0;
  for (const w of weights) total += w;
  let r = rand() * total;
  for (let i = 0; i < ids.length; i++) {
    r -= weights[i] || 0;
    if (r <= 0) return ids[i];
  }
  return ids[ids.length - 1];
}
