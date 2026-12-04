// 玩家受伤与死亡表现：护盾抵挡、飘字、震屏、低血提示。
// 数值结算在 sim/player/combat.js，这里只做"游戏层"的反应。
import { CFG } from "../config.js";

// 对玩家造成伤害：护盾抵挡不算受伤
export function hurtPlayer(game, amount, sx, sz) {
  const p = game.player;
  if (!p.alive || game.state !== "PLAYING") return 0;
  const dealt = p.takeDamage(amount);
  if (dealt > 0) {
    game.score.noteDamage();
    game.camera.addTrauma(Math.min(0.6, 0.2 + dealt * 0.012));
    game.vfx.floatText({ x: p.pos.x, y: 1, z: p.pos.z }, "-" + Math.round(dealt), "hurt");
    game.hud.hurtFrom(sx, sz);
    game.sfx("hurt");
    if (!p.alive) game.bus.emit("player:died");
  } else if (p.absorbed) {
    game.vfx.shieldPop(p.pos);
    game.sfx("shield");
  }
  return dealt;
}

export function onPlayerDeath(game) {
  const p = game.player;
  // 车体留在原地变黑灰并起火，直到重开才恢复
  if (game.wrecks) game.wrecks.wreck(p.model.root, { radius: 1.9, hold: Infinity, burn: 2.6, detach: false });
  game.camera.addTrauma(1);
  game.sfx("explodeBig");
  game.hud.banner("装甲被击穿", "", "dead");
  game.phase = "DEATH";
  game.phaseT = CFG.time.deathTime;
  game.timeScale = CFG.time.deathSlow;
}

// 低装甲提示：跌破阈值时响一次，之后每 1.5 秒一次
export function lowHpTick(game, real) {
  const p = game.player;
  const low = p.alive && p.hp < p.stats.maxHp * CFG.pickup.lowHpThreshold;
  if (low) {
    game.lowHpTimer -= real;
    if (!game.lowHp || game.lowHpTimer <= 0) {
      game.sfx("lowHp");
      game.lowHpTimer = 1.5;
    }
  }
  game.lowHp = low;
}
