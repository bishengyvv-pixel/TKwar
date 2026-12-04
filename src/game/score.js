// 得分、连击与统计。纯逻辑，不依赖 Three.js。
import { CFG } from "../config.js";

export class Score {
  constructor() {
    this.value = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.kills = 0;
    this.shots = 0;
    this.hits = 0;
    this.waveDamaged = false;
    this.time = 0;
  }

  get multiplier() {
    const S = CFG.score;
    return 1 + Math.min(this.combo, S.comboCap) * S.comboStep;
  }

  get accuracy() {
    return this.shots ? this.hits / this.shots : 0;
  }

  addKill(points) {
    this.combo += 1;
    this.comboTimer = CFG.score.comboWindow;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.kills += 1;
    this.value += Math.round(points * this.multiplier);
  }

  addWaveClear(wave, flawless) {
    const S = CFG.score;
    this.value += S.waveClear * wave + (flawless ? S.flawless * wave : 0);
  }

  noteShot() { this.shots += 1; }
  noteHit() { this.hits += 1; }
  noteDamage() { this.waveDamaged = true; }
  resetWaveFlags() { this.waveDamaged = false; }

  update(dt) {
    this.time += dt;
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }
  }
}
