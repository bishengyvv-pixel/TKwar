// 引擎声：两路低频振荡器过低通（兜底）+ 三段采样循环层（怠速 / 66% / 99%，交叉淡化）。
// 三段各自常驻、起始相位错开，避免同段频率叠加时相位抵消。
import { ENGINE_LOOPS } from "./sample-map.js";

const PHASE = [0.4, 1.1, 2.3];
const IDLE_HOLD = 0.55;
const CROSSFADE = 0.15;

function bus(sys) {
  return sys.sfxBus || sys.master;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// 三段的归一化权重（和为 1）：怠速 0→0.40 淡出，66% 在 0.40 处最高、0.75 处归零，
// 99% 从 0.40 淡入、0.75 之后独占。见 docs/audio/tiger-integration-plan.md §3.4。
export function engineWeights(r) {
  const x = clamp01(r);
  const idle = clamp01(1 - x / 0.4);
  const mid = clamp01(Math.min(x / 0.4, (0.75 - x) / 0.35));
  const high = clamp01((x - 0.4) / 0.35);
  return [idle, mid, high];
}

export function engineStage(r) {
  const w = engineWeights(r);
  let best = 0;
  for (let i = 1; i < w.length; i++) if (w[i] > w[best]) best = i;
  return best;
}

export function createEngine(sys) {
  const ctx = sys.ctx;
  const o1 = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  o1.type = "sawtooth";
  o2.type = "square";
  o1.frequency.value = 46;
  o2.frequency.value = 69;
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = 240;
  f.Q.value = 2;
  const g = ctx.createGain();
  g.gain.value = 0;
  o1.connect(f);
  o2.connect(f);
  f.connect(g);
  g.connect(bus(sys));
  o1.start();
  o2.start();
  return { o1, o2, f, g, segments: null };
}

// 采样就绪后建三条循环引擎声，合成振荡器在 80ms 内淡出。
export function ensureSampleEngine(sys) {
  const e = sys.engine;
  if (!e || e.segments || !sys.bank || !sys.bankReady) return;
  const buffers = [];
  for (const seg of ENGINE_LOOPS) {
    const buf = sys.bank.get(seg.id);
    if (!buf) return; // 少一段就不切采样，继续用振荡器
    buffers.push(buf);
  }
  try {
    const ctx = sys.ctx;
    const segments = [];
    for (let i = 0; i < buffers.length; i++) {
      const src = ctx.createBufferSource();
      src.buffer = buffers[i];
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(bus(sys));
      src.start(0, PHASE[i] % buffers[i].duration);
      segments.push({ src, gain });
    }
    const t = ctx.currentTime;
    e.g.gain.setTargetAtTime(0, t, 0.08);
    e.segments = segments;
  } catch (err) {
    // 失败就继续用振荡器
  }
}

export function updateEngine(sys, ratio, on) {
  const e = sys.engine;
  if (!e || !sys.ctx || sys.failed) return;
  try {
    const t = sys.ctx.currentTime;
    const r = Math.max(0, Math.min(1.5, ratio));
    const x = Math.min(1, r);
    if (e.segments) {
      const w = engineWeights(x);
      const total = on ? 0.1 + 0.16 * x : 0.1 * IDLE_HOLD;
      let lo = 0;
      for (let i = 0; i < e.segments.length; i++) {
        const seg = e.segments[i];
        const hi = ENGINE_LOOPS[i].upTo;
        const local = clamp01((x - lo) / Math.max(1e-6, hi - lo));
        // 同一段两端用 ±3% 的速率差，避免长按巡航时听出"同一个循环"
        const rate = 0.97 + 0.06 * local;
        seg.src.playbackRate.setTargetAtTime(rate, t, 0.12);
        const weight = on ? w[i] : i === 0 ? IDLE_HOLD : 0;
        seg.gain.gain.setTargetAtTime(total * weight, t, CROSSFADE);
        lo = hi;
      }
      e.g.gain.setTargetAtTime(0, t, 0.08);
      return;
    }
    e.o1.frequency.setTargetAtTime(46 + r * 60, t, 0.08);
    e.o2.frequency.setTargetAtTime(69 + r * 90, t, 0.08);
    e.f.frequency.setTargetAtTime(240 + r * 420, t, 0.1);
    e.g.gain.setTargetAtTime(on ? 0.05 + r * 0.05 : 0, t, 0.12);
  } catch (err) {
    // 音频失败不影响游戏
  }
}
