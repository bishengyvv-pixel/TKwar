// 引擎声：两路低频振荡器过低通，随速度变调。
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
  g.connect(sys.master);
  o1.start();
  o2.start();
  return { o1, o2, f, g };
}

export function updateEngine(sys, ratio, on) {
  const e = sys.engine;
  if (!e || !sys.ctx || sys.failed) return;
  try {
    const t = sys.ctx.currentTime;
    const r = Math.max(0, Math.min(1.5, ratio));
    e.o1.frequency.setTargetAtTime(46 + r * 60, t, 0.08);
    e.o2.frequency.setTargetAtTime(69 + r * 90, t, 0.08);
    e.f.frequency.setTargetAtTime(240 + r * 420, t, 0.1);
    e.g.gain.setTargetAtTime(on ? 0.05 + r * 0.05 : 0, t, 0.12);
  } catch (err) {
    // 音频失败不影响游戏
  }
}
