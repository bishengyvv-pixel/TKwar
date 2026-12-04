// 波次内的四个阶段：INTRO（横幅）→ ACTIVE（刷怪）→ CLEAR（慢动作）→ UPGRADE（三选一）；
// 玩家阵亡走 DEATH，计时结束进结算。
import { CFG } from "../config.js";
import { openUpgrade } from "./state-machine.js";

export function beginWave(game, n) {
  game.wave = n;
  game.phase = "INTRO";
  game.phaseT = CFG.director.introTime;
  game.director.startWave(n);
  game.score.resetWaveFlags();
  game.world.resetProps();
  const boss = n % 5 === 0;
  game.hud.banner(
    boss ? "BOSS 来袭" : "第 " + n + " 波",
    boss ? "第 " + n + " 波 · 重装堡垒" : "消灭所有敌人",
    boss ? "boss" : "wave"
  );
  game.sfx(boss ? "bossAlarm" : "horn");
}

export function updatePhase(game, real, dt) {
  if (game.phase === "INTRO") {
    game.phaseT -= real;
    if (game.phaseT <= 0) {
      game.phase = "ACTIVE";
      game.director.timer = 0;
    }
  } else if (game.phase === "ACTIVE") {
    game.director.update(dt);
    if (game.director.remaining === 0) waveCleared(game);
  } else if (game.phase === "CLEAR") {
    game.phaseT -= real;
    if (game.phaseT <= 0) {
      game.timeScale = 1;
      openUpgrade(game);
    }
  } else if (game.phase === "DEATH") {
    game.phaseT -= real;
    if (game.phaseT <= 0) game.gameOver();
  }
}

export function waveCleared(game) {
  const flawless = !game.score.waveDamaged;
  const before = game.score.value;
  game.score.addWaveClear(game.wave, flawless);
  const gain = game.score.value - before;
  game.phase = "CLEAR";
  game.phaseT = CFG.time.clearTime;
  game.timeScale = CFG.time.clearSlow;
  // 清场后不再有流弹伤人
  game.projectiles.clear();
  game.hud.banner(flawless ? "无伤清场" : "清场", "+" + gain + " 分", "clear");
  game.sfx("pickup");
}
