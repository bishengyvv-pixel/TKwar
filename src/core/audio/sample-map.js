// 事件 → 采样映射表（纯数据，可单测）：增益、随机速率、变体权重、并发上限与最小间隔。
// 没有出现在这里的 13 个事件继续用 recipes.js 的实时合成。
// 主炮主声是外部炮口爆音（cannon_close_4/2），另叠炮口爆音尾（88mm_InternalFire_Expl-004）、
// 低频“咚”（CoreBass-56）与近机位的车内声（body_int）；爆炸用烟尘爆 + 远场炮兵落弹。
export const SAMPLE_MAP = {
  cannon: {
    ids: ["cannon_blast", "cannon_blast_2"],
    weights: [0.7, 0.3],
    gain: 0,
    rate: [0.97, 1.03],
    gap: 0.05,
    voices: 3,
    layers: [
      // 炮口爆音的尾音：2 秒的远场爆炸，带金属余响
      { ids: ["cannon_expl"], gain: -8, delay: 0.01 },
      // 极短的低频“咚”，小喇叭上补冲击
      { ids: ["corebass_thump"], gain: -9, delay: 0 },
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
    ids: ["expl_smoke_3"],
    gain: 2,
    rate: [0.95, 1.08],
    gap: 0.05,
    voices: 3
  },
  explodeBig: {
    ids: ["exp_big"],
    gain: 0,
    rate: [0.95, 1.05],
    gap: 0.12,
    voices: 2,
    layers: [{ ids: ["corebass_deep"], gain: -6, delay: 0 }]
  },
  casing: {
    ids: ["casing"],
    gain: -10,
    rate: [0.95, 1.1],
    gap: 0.15,
    voices: 2,
    synth: false
  },
  // 开局一次性的启动声（没有采样时静默，不叠合成）
  engineStart: {
    ids: ["tiger_start"],
    gain: -4,
    rate: [1.0, 1.0],
    gap: 0.5,
    voices: 1,
    synth: false
  }
};

// 引擎三段（怠速 / 巡航 / 全油门），upTo 是"这一段覆盖到的速度比上限"，最后一段必须为 1。
export const ENGINE_LOOPS = [
  { id: "tiger_idle", upTo: 0.4 },
  { id: "tiger_cruise", upTo: 0.75 },
  { id: "tiger_max", upTo: 1.0 }
];

// 履带两层：行进 + 刮蹭（转向时推刮蹭层）。
export const TRACK_LOOPS = {
  move: "tiger_tracks",
  scrape: "tiger_tracks_scrape"
};

// 解码顺序：常用的一次性音在前，循环层在后，启动时更快有声音。
export const SAMPLE_ORDER = [
  "cannon_blast",
  "cannon_blast_2",
  "cannon_expl",
  "corebass_thump",
  "tiger_body_int",
  "mg_01",
  "mg_02",
  "hit_metal",
  "expl_smoke_3",
  "exp_big",
  "corebass_deep",
  "casing",
  "tiger_start",
  "tiger_idle",
  "tiger_cruise",
  "tiger_max",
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
