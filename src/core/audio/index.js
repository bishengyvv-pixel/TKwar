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
    // 试听台用：事件级增益偏置（dB）与总线档位，正常游戏恒为 now/{}
    this.eventBoost = {};
    this.busProfile = "now";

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
    this.comp = comp;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    // 爆炸独立总线：走轻压缩，避免被主压缩器（12:1）压掉冲击力；
    // 末级再挂一个限幅，防止多层爆炸叠加削波。
    this.fxBus = ctx.createGain();
    this.fxBus.gain.value = 1.0;
    const fxComp = ctx.createDynamicsCompressor();
    fxComp.threshold.value = -2;
    fxComp.knee.value = 0;
    fxComp.ratio.value = 4;
    fxComp.attack.value = 0.003;
    fxComp.release.value = 0.15;
    this.fxBus.connect(fxComp);
    fxComp.connect(ctx.destination);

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

  // 试听台（?sfxp）：在"现状"与"冲击力方案"两套总线参数间切换，用于对比试听。
  // mode: "now" = 当前代码默认；"plan" = docs/audio/sfx-impact-plan.md 的 L1 参数。
  setBusProfile(mode) {
    this.busProfile = mode === "plan" ? "plan" : "now";
    const plan = this.busProfile === "plan";
    this.volume = plan ? 0.62 : 0.55;
    this.eventBoost = plan ? { cannon: 4, explodeBig: 2 } : {};
    if (!this.ctx || !this.master) return;
    try {
      const t = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, t, 0.02);
      if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(plan ? 1.0 : BUS_GAIN, t, 0.02);
      if (this.comp) {
        const c = this.comp;
        c.threshold.setTargetAtTime(plan ? -10 : -24, t, 0.02);
        c.ratio.setTargetAtTime(plan ? 4 : 12, t, 0.02);
        c.attack.setTargetAtTime(plan ? 0.004 : 0.003, t, 0.02);
        c.release.setTargetAtTime(plan ? 0.18 : 0.25, t, 0.02);
        c.knee.setTargetAtTime(plan ? 6 : 30, t, 0.02);
      }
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

      // 采样成功就不再叠合成音，二者互斥；爆炸额外补一层低频"体感"，
      // 素材本身是低频长尾，在中低音喇叭上几乎听不见（见 sfx-impact-plan §6 L2）。
      if (this.sampleOn && playEvent(this, name)) {
        if (name === "explode" || name === "explodeBig") this._boom(name);
        return;
      }
      const fn = SOUNDS[name];
      if (fn) fn(this);
    } catch (e) {
      // 音频失败不影响游戏
    }
  }

  // 爆炸的低频补层：素材的低频在小喇叭上放不出来，用一段下滑正弦 + 低通噪声补"推"，
  // 直接接 master（爆炸本身也走 master，见 voice.js 的 DRY_EVENTS）。
  _boom(kind) {
    const big = kind === "explodeBig";
    try {
      const dest = this.fxBus || this.master;
      this._tone("sine", big ? 82 : 118, big ? 26 : 38, big ? 1.05 : 0.5, big ? 0.72 : 0.45, 0, dest);
      this._noise(big ? 0.85 : 0.4, big ? 0.45 : 0.26, big ? 700 : 1100, big ? 90 : 130, 0.7, "lowpass", 0, dest);
    } catch (e) {
      // 忽略
    }
  }

  // 调试/验收用：当前采样状态快照
  stats() {    const t = this.track;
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

  _tone(type, f0, f1, dur, vol, delay = 0, dest = null) {
    tone(this, type, f0, f1, dur, vol, delay, dest);
  }

  _noise(dur, vol, f0, f1, q = 0.8, type = "lowpass", delay = 0, dest = null) {
    noise(this, dur, vol, f0, f1, q, type, delay, dest);
  }
}
