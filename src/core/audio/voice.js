// 一次性采样声部：建 BufferSource + Gain，结束自动回收。
// 超过单事件并发或总声部上限时直接丢弃（不排队），避免爆炸连发糊成一片。
import { SAMPLE_MAP, TOTAL_VOICES, pickVariant } from "./sample-map.js";

export function playEvent(sys, name) {
  if (!sys.sampleOn || !sys.ctx || !sys.bank || sys.bank.size === 0) return false;
  const ev = SAMPLE_MAP[name];
  if (!ev) return false;
  const id = pickVariant(ev);
  const buf = sys.bank.get(id);
  if (!buf) return false;

  const used = sys.voices.get(id) || 0;
  if (used >= ev.voices || sys.voiceTotal >= TOTAL_VOICES) return true;
  if (sys.ctx.state !== "running") return false;

  try {
    const ctx = sys.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const [lo, hi] = ev.rate;
    src.playbackRate.value = lo + Math.random() * (hi - lo);

    const g = ctx.createGain();
    g.gain.value = Math.pow(10, ev.gain / 20) * (sys.sampleGain || 1);
    src.connect(g);
    g.connect(sys.sfxBus || sys.master);

    sys.voices.set(id, used + 1);
    sys.voiceTotal++;
    sys.samplePlays[name] = (sys.samplePlays[name] || 0) + 1;

    src.onended = () => {
      sys.voices.set(id, Math.max(0, (sys.voices.get(id) || 1) - 1));
      sys.voiceTotal = Math.max(0, sys.voiceTotal - 1);
      try {
        src.disconnect();
        g.disconnect();
      } catch (e) {
        // 忽略
      }
    };

    src.start();
    if (name === "explodeBig" && typeof sys.duck === "function") sys.duck();
    return true;
  } catch (e) {
    return false;
  }
}
