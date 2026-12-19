// 一次性采样声部：建 BufferSource + Gain，结束自动回收。
// 主变体之外还可以按 ev.layers 叠几层（击发瞬态 / 低频 / 车内声）；
// 声部计数按实际创建的节点累加，超过单事件并发或总声部上限时直接丢弃（不排队）。
import { SAMPLE_MAP, TOTAL_VOICES, pickVariant } from "./sample-map.js";

const LAYER_VOICES = 2;
const NEAR_THRESHOLD = 0.4;
// 爆炸声走 master（绕过 sfxBus）：explodeBig 自己会触发 duck() 压低总线，
// 若爆炸也挂在 sfxBus 上，就等于"自己压自己"，尾音立刻矮一截。
const DRY_EVENTS = { explode: true, explodeBig: true };

function spawn(sys, id, gainDb, rate, delay, voiceCap, dest) {
  const buf = sys.bank.get(id);
  if (!buf) return false;
  const used = sys.voices.get(id) || 0;
  if (used >= voiceCap || sys.voiceTotal >= TOTAL_VOICES) return false;
  try {
    const ctx = sys.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lo = rate ? rate[0] : 1;
    const hi = rate ? rate[1] : 1;
    src.playbackRate.value = lo + Math.random() * (hi - lo);

    const g = ctx.createGain();
    g.gain.value = Math.pow(10, gainDb / 20) * (sys.sampleGain || 1);
    src.connect(g);
    g.connect(dest || sys.sfxBus || sys.master);

    sys.voices.set(id, used + 1);
    sys.voiceTotal++;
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
    src.start(ctx.currentTime + (delay || 0));
    return true;
  } catch (e) {
    return false;
  }
}

function spawnLayers(sys, ev, boost) {
  for (const layer of ev.layers || []) {
    if (layer.nearOnly && (sys.nearAmount || 0) < NEAR_THRESHOLD) continue;
    const ids = layer.ids || [];
    if (!ids.length) continue;
    const id = ids.length > 1 ? pickVariant(layer) : ids[0];
    // 任一层失败只丢那一层，不影响主声部
    spawn(sys, id, layer.gain + boost, layer.rate, layer.delay, LAYER_VOICES);
  }
}

export function playEvent(sys, name) {
  if (!sys.sampleOn || !sys.ctx || !sys.bank || sys.bank.size === 0) return false;
  const ev = SAMPLE_MAP[name];
  if (!ev) return false;
  const id = pickVariant(ev);
  if (!sys.bank.has(id)) return false;
  if (sys.ctx.state !== "running") return false;

  const used = sys.voices.get(id) || 0;
  if (used >= ev.voices || sys.voiceTotal >= TOTAL_VOICES) return true;
  const boost = (sys.eventBoost && sys.eventBoost[name]) || 0;
  const dest = DRY_EVENTS[name] ? sys.fxBus || sys.master : sys.sfxBus || sys.master;
  if (!spawn(sys, id, ev.gain + boost, ev.rate, 0, ev.voices, dest)) return false;

  spawnLayers(sys, ev, boost);
  sys.samplePlays[name] = (sys.samplePlays[name] || 0) + 1;
  sys.variantPlays[id] = (sys.variantPlays[id] || 0) + 1;
  if (name === "explodeBig" && typeof sys.duck === "function") sys.duck();
  return true;
}
