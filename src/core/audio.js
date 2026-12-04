// WebAudio 合成音效：全部实时生成，不加载任何音频文件；任何失败都不影响游戏。
const MIN_GAP = {
  mg: 0.045,
  hit: 0.05,
  enemyShot: 0.07,
  explode: 0.05,
  break: 0.06,
  hurt: 0.08,
  pickup: 0.08,
  cannon: 0.05,
  mortar: 0.08,
  bossShot: 0.08,
  summon: 0.2
};

const SOUNDS = {
  cannon(a) {
    a._noise(0.28, 0.9, 1800, 120, 0.8);
    a._tone("sine", 150, 38, 0.32, 0.9);
  },
  mg(a) {
    a._noise(0.06, 0.32, 3200, 900, 0.7, "bandpass");
    a._tone("square", 240, 120, 0.05, 0.12);
  },
  explode(a) {
    a._noise(0.5, 0.75, 1400, 90, 0.7);
    a._tone("sine", 110, 30, 0.42, 0.6);
  },
  explodeBig(a) {
    a._noise(0.95, 1.0, 900, 50, 0.6);
    a._tone("sine", 85, 22, 0.85, 0.95);
    a._noise(0.5, 0.4, 3000, 300, 0.5, "bandpass", 0.06);
  },
  hit(a) {
    a._tone("triangle", 980, 520, 0.07, 0.22);
  },
  break(a) {
    a._noise(0.16, 0.45, 2400, 500, 0.9, "bandpass");
    a._tone("square", 180, 70, 0.1, 0.12);
  },
  enemyShot(a) {
    a._tone("square", 520, 210, 0.1, 0.1);
  },
  mortar(a) {
    a._tone("sine", 210, 70, 0.26, 0.4);
    a._noise(0.2, 0.25, 700, 150, 0.8);
  },
  bossShot(a) {
    a._tone("sawtooth", 190, 55, 0.3, 0.35);
    a._noise(0.3, 0.5, 1500, 150, 0.7);
  },
  bossCharge(a) {
    a._tone("sawtooth", 90, 320, 0.9, 0.3);
  },
  summon(a) {
    a._tone("square", 300, 900, 0.28, 0.16);
  },
  hurt(a) {
    a._tone("sawtooth", 300, 110, 0.16, 0.3);
    a._noise(0.12, 0.35, 900, 200, 0.8);
  },
  shield(a) {
    a._tone("sine", 1200, 300, 0.3, 0.3);
    a._tone("triangle", 1800, 600, 0.22, 0.15, 0.03);
  },
  pickup(a) {
    a._tone("triangle", 660, 660, 0.09, 0.28);
    a._tone("triangle", 990, 990, 0.14, 0.28, 0.08);
  },
  ui(a) {
    a._tone("square", 740, 880, 0.06, 0.14);
  },
  horn(a) {
    a._tone("sawtooth", 196, 196, 0.32, 0.22);
    a._tone("sawtooth", 294, 294, 0.5, 0.24, 0.3);
  },
  bossAlarm(a) {
    for (let i = 0; i < 3; i++) {
      a._tone("square", 440, 440, 0.22, 0.2, i * 0.5);
      a._tone("square", 330, 330, 0.22, 0.2, i * 0.5 + 0.25);
    }
  },
  lowHp(a) {
    a._tone("square", 880, 880, 0.08, 0.16);
    a._tone("square", 880, 880, 0.08, 0.16, 0.14);
  }
};

export class AudioSys {
  constructor(muted) {
    this.muted = !!muted;
    this.volume = 0.55;
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.engine = null;
    this.last = {};
    this.failed = false;
  }

  // 首次用户操作时创建并恢复 AudioContext
  unlock() {
    if (this.failed) return;
    try {
      if (!this.ctx) this._init();
      if (this.ctx && this.ctx.state === "suspended") {
        const r = this.ctx.resume();
        if (r && r.catch) r.catch(() => {});
      }
    } catch (e) {
      this.failed = true;
    }
  }

  _init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      this.failed = true;
      return;
    }
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    // 压限，避免多个爆炸叠加爆音
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp);
    comp.connect(ctx.destination);

    const len = Math.floor(ctx.sampleRate * 1.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buf;
    this._initEngine();
  }

  // 引擎：两路低频振荡器过低通，随速度变调
  _initEngine() {
    const ctx = this.ctx;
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
    g.connect(this.master);
    o1.start();
    o2.start();
    this.engine = { o1, o2, f, g };
  }

  setEngine(ratio, on) {
    const e = this.engine;
    if (!e || !this.ctx || this.failed) return;
    try {
      const t = this.ctx.currentTime;
      const r = Math.max(0, Math.min(1.5, ratio));
      e.o1.frequency.setTargetAtTime(46 + r * 60, t, 0.08);
      e.o2.frequency.setTargetAtTime(69 + r * 90, t, 0.08);
      e.f.frequency.setTargetAtTime(240 + r * 420, t, 0.1);
      e.g.gain.setTargetAtTime(on ? 0.05 + r * 0.05 : 0, t, 0.12);
    } catch (err) {
      // 音频失败不影响游戏
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (!this.master || !this.ctx) return;
    try {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    } catch (e) {
      // 忽略
    }
  }

  play(name) {
    if (this.failed || !this.ctx || this.muted) return;
    const fn = SOUNDS[name];
    if (!fn) return;
    try {
      if (this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const gap = MIN_GAP[name] || 0.03;
      if (now - (this.last[name] || -1) < gap) return;
      this.last[name] = now;
      fn(this);
    } catch (e) {
      // 音频失败不影响游戏
    }
  }

  _tone(type, f0, f1, dur, vol, delay = 0) {
    const ctx = this.ctx;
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
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  _noise(dur, vol, f0, f1, q = 0.8, type = "lowpass", delay = 0) {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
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
    g.connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.03);
  }
}
