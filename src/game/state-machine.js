// 游戏状态切换：标题 / 战斗 / 暂停 / 升级 / 结算。
// 只改状态、界面与输入锁，不推进模拟；每帧推进在 game.js 的 frame()。
import { Score } from "../sim/score.js";
import { rollChoices, applyUpgrade } from "./upgrades.js";
import { writeSave } from "./storage.js";

export function resetField(game) {
  game.wrecks.clear();
  game.enemies.clear();
  game.projectiles.clear();
  game.pickups.clear();
  game.vfx.clear();
  game.world.resetProps();
  game.player.reset();
  game.score = new Score();
  game.director.reset();
  game.lowHp = false;
  game.lowHpTimer = 0;
  game.choices = [];
  game.timeScale = 1;
}

export function toTitle(game) {
  resetField(game);
  game.state = "TITLE";
  game.phase = null;
  game.wave = 0;
  game.camera.snap(game.player);
  game.input.unlock();
  game.hud.show(false);
  game.menus.showTitle();
  document.body.classList.remove("playing");
}

export function startGame(game) {
  resetField(game);
  game.state = "PLAYING";
  game.camera.snap(game.player);
  game.input.lock();
  game.menus.hideAll();
  game.hud.show(true);
  document.body.classList.add("playing");
  game.audio.unlock();
  // 开局一次性的引擎启动声（采样未就绪时静默，不叠合成）
  game.audio.play("engineStart");
  game.last = performance.now();
  game.beginWave(1);
}

export function openUpgrade(game) {
  game.choices = rollChoices(game.player.levels, game.upgradeRng, 3);
  game.state = "UPGRADE";
  game.upgradeAt = performance.now();
  game.input.unlock();
  game.input.clear();
  document.body.classList.remove("playing");
  game.menus.showUpgrade(game.choices);
}

export function chooseUpgrade(game, id) {
  if (game.state !== "UPGRADE") return false;
  // 菜单刚出现的一瞬间不接受点击，避免误选
  if (performance.now() - game.upgradeAt < 350) return false;
  if (game.choices.indexOf(id) < 0) return false;
  const p = game.player;
  const prevShield = p.stats.shieldLevel;
  if (!applyUpgrade(p, id)) return false;
  p.syncUpgrades(prevShield);
  game.sfx("ui");
  game.state = "PLAYING";
  game.input.lock();
  game.menus.hideAll();
  document.body.classList.add("playing");
  game.beginWave(game.wave + 1);
  return true;
}

export function pause(game) {
  if (game.state !== "PLAYING") return;
  game.state = "PAUSED";
  game.pauseAt = performance.now();
  game.input.unlock();
  game.input.clear();
  document.body.classList.remove("playing");
  game.menus.show("pause");
}

export function resume(game) {
  if (game.state !== "PAUSED") return;
  game.state = "PLAYING";
  game.last = performance.now();
  game.input.lock();
  game.menus.hideAll();
  document.body.classList.add("playing");
  game.sfx("ui");
}

export function gameOver(game) {
  game.state = "GAMEOVER";
  game.timeScale = 1;
  game.input.unlock();
  document.body.classList.remove("playing");
  const s = game.score;
  const save = game.save;
  const record = s.value > save.highScore;
  save.highScore = Math.max(save.highScore, s.value);
  save.bestWave = Math.max(save.bestWave, game.wave);
  writeSave(game.storage, save);
  game.menus.showGameOver({
    score: s.value,
    wave: game.wave,
    kills: s.kills,
    accuracy: s.accuracy,
    time: s.time,
    maxCombo: s.maxCombo,
    best: save.highScore,
    record
  });
}
