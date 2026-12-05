// 履带层：两层循环——"行进"随速度变大，"刮蹭"只在转向时推起来；静止后淡出。
import { TRACK_LOOPS } from "./sample-map.js";

function bus(sys) {
  return sys.sfxBus || sys.master;
}

function createLayer(sys, id) {
  const buf = sys.bank.get(id);
  if (!buf) return null;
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
    return { src, gain };
  } catch (err) {
    return null;
  }
}

function ensureLayers(sys) {
  if (sys.track || !sys.bank || !sys.bankReady) return;
  const move = createLayer(sys, TRACK_LOOPS.move);
  const scrape = createLayer(sys, TRACK_LOOPS.scrape);
  // 行进层是主体，缺它就不启用履带采样（刮蹭层可以缺）
  sys.track = move ? { move, scrape } : null;
}

export function updateTrack(sys, ratio, steer, on) {
  if (!sys.ctx || sys.failed) return;
  ensureLayers(sys);
  const t = sys.track;
  if (!t) return;
  try {
    const r = Math.max(0, Math.min(1, ratio));
    const now = sys.ctx.currentTime;
    const turning = Math.abs(steer) > 0.1;
    const moveGain = on ? Math.min(0.18, r * 0.22) : 0;
    t.move.src.playbackRate.setTargetAtTime(0.82 + 0.5 * r, now, 0.12);
    t.move.gain.gain.setTargetAtTime(moveGain, now, on ? 0.08 : 0.2);
    if (t.scrape) {
      const scrapeGain = on && turning ? Math.min(0.12, r * 0.16) : 0;
      t.scrape.src.playbackRate.setTargetAtTime(0.9 + 0.3 * r, now, 0.12);
      t.scrape.gain.gain.setTargetAtTime(scrapeGain, now, 0.08);
    }
  } catch (err) {
    // 忽略
  }
}
