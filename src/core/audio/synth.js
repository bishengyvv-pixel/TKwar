// 单个音符：振荡器 + 包络，可带延迟。
export function tone(sys, type, f0, f1, dur, vol, delay = 0, dest = null) {
  const ctx = sys.ctx;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(dest || sys.sfxBus || sys.master);
  o.start(t);
  o.stop(t + dur + 0.03);
}

// 一段噪声：白噪声缓冲 + 带通/低通扫频。
export function noise(sys, dur, vol, f0, f1, q = 0.8, type = "lowpass", delay = 0, dest = null) {
  const ctx = sys.ctx;
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = sys.noise;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f);
  f.connect(g);
  g.connect(dest || sys.sfxBus || sys.master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.03);
}
