// 音效配方表：每个音效由若干振荡/噪声片段组成，全部实时合成。
export const MIN_GAP = {
  mg: 0.045,
  hit: 0.05,
  enemyShot: 0.07,
  explode: 0.05,
  kill: 0.04,
  break: 0.06,
  hurt: 0.08,
  pickup: 0.08,
  cannon: 0.05,
  mortar: 0.08,
  bossShot: 0.08,
  summon: 0.2
};

export const SOUNDS = {
  cannon(a) {
    a._noise(0.28, 0.9, 1800, 120, 0.8);
    a._tone("sine", 150, 38, 0.32, 0.9);
  },
  mg(a) {
    a._noise(0.06, 0.32, 3200, 900, 0.7, "bandpass");
    a._tone("square", 240, 120, 0.05, 0.12);
  },
  // 普通敌人被击毁：短促的金属崩裂，不能做成爆炸（机枪连杀会像在开炮）
  kill(a) {
    a._noise(0.13, 0.34, 2600, 720, 0.9, "bandpass");
    a._tone("triangle", 240, 96, 0.11, 0.16);
    a._noise(0.17, 0.22, 520, 110, 0.6);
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
