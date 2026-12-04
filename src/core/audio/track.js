// 履带层：低速几乎无声，随速度变大，转向时略强；静止后淡出。
import { LOOP_SAMPLES } from "./sample-map.js";

function bus(sys) {
  return sys.sfxBus || sys.master;
}

function ensureLayer(sys) {
  if (sys.track || !sys.bank || !sys.bankReady) return;
  const buf = sys.bank.get(LOOP_SAMPLES.track);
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
    sys.track = { src, gain };
  } catch (err) {
    sys.track = null;
  }
}

export function updateTrack(sys, ratio, steer, on) {
  if (!sys.ctx || sys.failed) return;
  ensureLayer(sys);
  const t = sys.track;
  if (!t) return;
  try {
    const r = Math.max(0, Math.min(1, ratio));
    const now = sys.ctx.currentTime;
    const turning = Math.abs(steer) > 0.1 ? 1.25 : 1;
    const target = on ? Math.min(0.18, r * 0.18) * turning : 0;
    t.src.playbackRate.setTargetAtTime(0.8 + 0.6 * r, now, 0.12);
    t.gain.gain.setTargetAtTime(target, now, on ? 0.08 : 0.2);
  } catch (err) {
    // 忽略
  }
}
