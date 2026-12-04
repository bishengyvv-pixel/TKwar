// 引擎声：两路低频振荡器过低通（兜底）+ 采样循环层（就绪后交叉切过去）。
import { LOOP_SAMPLES } from "./sample-map.js";

function bus(sys) {
  return sys.sfxBus || sys.master;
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
  return { o1, o2, f, g, sample: null };
}

// 采样就绪后建一条循环引擎声，合成振荡器在 80ms 内淡出。
export function ensureSampleEngine(sys) {
  const e = sys.engine;
  if (!e || e.sample || !sys.bank || !sys.bankReady) return;
  const buf = sys.bank.get(LOOP_SAMPLES.engine);
  if (!buf) return;
  try {
    const ctx = sys.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(gain);
    gain.connect(bus(sys));
    src.start();
    const t = ctx.currentTime;
    e.g.gain.setTargetAtTime(0, t, 0.08);
    e.sample = { src, gain };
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
    if (e.sample) {
      // 采样引擎：怠速 0.72、极速 1.28；停止时保留低速率、gain 归零（像怠速而不是熄火）
      const rate = 0.72 + 0.56 * Math.min(1, r);
      e.sample.src.playbackRate.setTargetAtTime(rate, t, 0.12);
      e.sample.gain.gain.setTargetAtTime(on ? 0.1 + 0.16 * Math.min(1, r) : 0, t, 0.1);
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
