// 玩家受伤与死亡表现：护盾抵挡、击穿提示、模块失效播报、低血提示。
// 数值结算在 sim/player/combat.js + sim/player/modules.js，这里只做"游戏层"的反应。
import { CFG } from "../config.js";
import { MODULES } from "../sim/player/modules.js";

const BREAK_TEXT = {
  trackL: "左履带被击毁",
  trackR: "右履带被击毁",
  engine: "发动机被击毁",
  turretRing: "炮塔环被击毁"
};

// 对玩家造成一次命中：opts = { x,y,z, dx,dy,dz, kind, pen, source }
export function hurtPlayer(game, amount, sx, sz, opts = {}) {
  const p = game.player;
  if (!p.alive || game.state !== "PLAYING") return 0;
  const ev = {
    amount,
    x: opts.x === undefined ? sx : opts.x,
    y: opts.y === undefined ? 1.2 : opts.y,
    z: opts.z === undefined ? sz : opts.z,
    dx: opts.dx || 0,
    dy: opts.dy || 0,
    dz: opts.dz || 0,
    kind: opts.kind || "he",
    pen: opts.pen || 0,
    source: opts.source || "unknown",
    pos: p.pos,
    heading: p.heading,
    turretYaw: p.turretYaw,
    rng: opts.rng
  };
  const res = p.takeDamage(ev);

  if (res.absorbed) {
    if (!game.benchMode) game.vfx.shieldPop(p.pos);
    game.sfx("shield");
    return 0;
  }

  const dealt = res.dealt || 0;
  if (dealt > 0) {
    game.score.noteDamage();
    if (!game.benchMode) game.camera.addTrauma(Math.min(0.6, 0.18 + dealt * 0.006));
    // 击穿才报"击穿"，未击穿的结构磨损只报数字，避免刷屏
    if (!game.benchMode) {
      game.vfx.floatText(
        { x: ev.x, y: Math.max(1, ev.y), z: ev.z },
        res.penetrated ? res.text + " -" + Math.round(dealt) : "-" + Math.round(dealt),
        res.penetrated ? "hurt" : "dmg"
      );
      game.hud.hurtFrom(sx, sz);
    }
    game.sfx(res.penetrated ? "hit" : "hurt");
  } else if (!game.benchMode) {
    // 未击穿且不掉结构：只溅火花
    game.vfx.hitSpark({ x: ev.x, y: ev.y, z: ev.z }, 0xffd27a);
  }

  if (res.broke) {
    const name = MODULES[res.broke] ? MODULES[res.broke].name : res.broke;
    game.sfx("break");
    if (!game.benchMode) {
      game.hud.banner(BREAK_TEXT[res.broke] || name + "失效", "机动/火力受损", "warn");
      game.camera.addTrauma(0.5);
      game.vfx.burst({ x: p.pos.x, y: 1.1, z: p.pos.z }, 0.8);
    }
  }

  if (!p.alive) game.bus.emit("player:died");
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

// 结构值跌破阈值时响一次，之后每 1.5 秒一次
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
