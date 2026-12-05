// WebAudio 音效：优先播放打包进 game.js 的采样，未就绪/解码失败时回退到实时合成。
// 任何失败都不影响游戏；`?nosample=1` 可整包回到纯合成。
import { MIN_GAP, SOUNDS } from "./recipes.js";
import { tone, noise } from "./synth.js";
import { createEngine, updateEngine, ensureSampleEngine, engineStage } from "./engine.js";
import { preload } from "./bank.js";
import { playEvent } from "./voice.js";
import { SAMPLE_MAP } from "./sample-map.js";
import { updateTrack } from "./track.js";

const BUS_GAIN = 0.9;
const DUCK_GAIN = 0.62;

function noSampleFlag() {
  try {
    return typeof location !== "undefined" && /(?:^|[?&])nosample=1\b/.test(location.search);
  } catch (e) {
    return false;
  }
}

export class AudioSys {
  constructor(muted, opts = {}) {
    this.muted = !!muted;
    this.volume = 0.55;
    this.sampleGain = 1;
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.noise = null;
    this.engine = null;
    this.track = null;
    this.last = {};
    this.failed = false;

    // 采样相关
    this.sampleOn = opts.samples !== false && !noSampleFlag();
    this.bank = new Map();
    this.bankReady = false;
    this.sampleFailed = [];
    this.voices = new Map();
    this.voiceTotal = 0;
    this.samplePlays = {};
    this.variantPlays = {};
    // 近机位（按住 Z）时由 game.js 每帧写入 0..1，车内炮声层据此出现
    this.nearAmount = 0;
    this._engineRatio = 0;
    this._preloading = false;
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
    // 采样与合成的统一总线：ducking 与后续调音量都动这里，master 语义不变
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = BUS_GAIN;
    this.sfxBus.connect(this.master);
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
    if (this.sampleOn) preload(this);
  }

  setEngine(ratio, on, steer = 0) {
    ensureSampleEngine(this);
    updateEngine(this, ratio, on);
    this._engineRatio = Math.max(0, Math.min(1, ratio));
    if (this.sampleOn) updateTrack(this, ratio, steer, on);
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

  // 大爆炸时把总线短暂压低，制造"压住其它声音"的重击感
  duck() {
    if (!this.sfxBus || !this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      const g = this.sfxBus.gain;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(DUCK_GAIN, t, 0.02);
      g.setTargetAtTime(BUS_GAIN, t + 0.25, 0.09);
    } catch (e) {
      // 忽略
    }
  }

  play(name) {
    if (this.failed || !this.ctx || this.muted) return;
    try {
      if (this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const ev = SAMPLE_MAP[name];
      const gap = Math.max(MIN_GAP[name] || 0, ev ? ev.gap : 0);
      if (now - (this.last[name] || -1) < gap) return;
      this.last[name] = now;

      // 采样成功就不再叠合成音，二者互斥
      if (this.sampleOn && playEvent(this, name)) return;
      const fn = SOUNDS[name];
      if (fn) fn(this);
    } catch (e) {
      // 音频失败不影响游戏
    }
  }

  // 调试/验收用：当前采样状态快照
  stats() {
    const t = this.track;
    return {
      sampleOn: this.sampleOn,
      bankReady: this.bankReady,
      bank: this.bank.size,
      failed: this.sampleFailed.slice(),
      voiceTotal: this.voiceTotal,
      nearAmount: this.nearAmount,
      engineStage: engineStage(this._engineRatio),
      engineRatio: this._engineRatio,
      trackLayers: t
        ? { move: t.move ? t.move.gain.gain.value : 0, scrape: t.scrape ? t.scrape.gain.gain.value : 0 }
        : null,
      plays: { ...this.samplePlays },
      variants: { ...this.variantPlays }
    };
  }

  _tone(type, f0, f1, dur, vol, delay = 0) {
    tone(this, type, f0, f1, dur, vol, delay);
  }

  _noise(dur, vol, f0, f1, q = 0.8, type = "lowpass", delay = 0) {
    noise(this, dur, vol, f0, f1, q, type, delay);
  }
}
