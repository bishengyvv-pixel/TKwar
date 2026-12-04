// WebAudio 合成音效：全部实时生成，不加载任何音频文件；任何失败都不影响游戏。
import { MIN_GAP, SOUNDS } from "./recipes.js";
import { tone, noise } from "./synth.js";
import { createEngine, updateEngine } from "./engine.js";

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
    this.engine = createEngine(this);
  }

  setEngine(ratio, on) {
    updateEngine(this, ratio, on);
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
    tone(this, type, f0, f1, dur, vol, delay);
  }

  _noise(dur, vol, f0, f1, q = 0.8, type = "lowpass", delay = 0) {
    noise(this, dur, vol, f0, f1, q, type, delay);
  }
}
