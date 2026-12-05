// 事件 → 采样映射表（纯数据，可单测）：增益、随机速率、变体权重、并发上限与最小间隔。
// 没有出现在这里的 13 个事件继续用 recipes.js 的实时合成。
// 主炮用虎式 88mm 的三段录音做变体，并可按层叠加击发瞬态 / 低频 / 车内声（见 layers）。
export const SAMPLE_MAP = {
  cannon: {
    ids: ["tiger_fire_1", "tiger_fire_2", "tiger_fire_4"],
    weights: [0.4, 0.35, 0.25],
    gain: 0,
    // 三段已经按不同炮击录过，速率只做 ±3% 的微调，避免听起来像同一发
    rate: [0.97, 1.03],
    gap: 0.05,
    voices: 3,
    layers: [
      { ids: ["tiger_trigger"], gain: -6, delay: 0 },
      { ids: ["tiger_corebass"], gain: -6, delay: 0.01 },
      // 近机位（按住 Z）才出现的"车内炮声"
      { ids: ["tiger_body_int"], gain: -9, delay: 0, nearOnly: true }
    ]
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

// 引擎三段（怠速 / 66% / 99%），upTo 是"这一段覆盖到的速度比上限"，最后一段必须为 1。
export const ENGINE_LOOPS = [
  { id: "tiger_idle", upTo: 0.4 },
  { id: "tiger_rpm66", upTo: 0.75 },
  { id: "tiger_rpm99", upTo: 1.0 }
];

// 履带两层：行进 + 刮蹭（转向时推刮蹭层）。
export const TRACK_LOOPS = {
  move: "tiger_tracks",
  scrape: "tiger_tracks_scrape"
};

// 解码顺序：常用的一次性音在前，循环层在后，启动时更快有声音。
export const SAMPLE_ORDER = [
  "tiger_fire_1",
  "tiger_fire_2",
  "tiger_fire_4",
  "tiger_trigger",
  "tiger_corebass",
  "tiger_body_int",
  "mg_01",
  "mg_02",
  "hit_metal",
  "explosion_small",
  "explosion_big",
  "casing",
  "tiger_idle",
  "tiger_rpm66",
  "tiger_rpm99",
  "tiger_tracks",
  "tiger_tracks_scrape"
];

// 同时存活的采样声部总上限（按节点计数，含叠层），防止极端连发时累积节点。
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
