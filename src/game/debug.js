// 调试与自动化：状态快照、生成敌人、跳波、改血。冒烟测试与实机核对都走这里。
export function captureState(game) {
  const p = game.player;
  const info = game.renderer.info.render;
  return {
    state: game.state,
    phase: game.phase,
    wave: game.wave,
    timeScale: game.timeScale,
    x: +p.pos.x.toFixed(3),
    z: +p.pos.z.toFixed(3),
    heading: +p.heading.toFixed(3),
    turretYaw: +p.turretYaw.toFixed(3),
    speed: +p.speed.toFixed(3),
    hp: +p.hp.toFixed(1),
    maxHp: p.stats.maxHp,
    alive: p.alive,
    shieldLevel: p.stats.shieldLevel,
    shieldReady: p.shieldReady,
    score: game.score.value,
    combo: game.score.combo,
    multiplier: +game.score.multiplier.toFixed(2),
    shots: game.score.shots,
    hits: game.score.hits,
    kills: game.score.kills,
    accuracy: +game.score.accuracy.toFixed(3),
    remaining: game.director.remaining,
    queue: game.director.queue.length,
    choices: game.choices.slice(),
    levels: { ...p.levels },
    muted: game.save.muted,
    audio: game.audio.ctx ? game.audio.ctx.state : "none",
    enemies: game.enemies.list.map((e) => ({
      type: e.type,
      hp: Math.round(e.hp),
      x: +e.x.toFixed(1),
      z: +e.z.toFixed(1)
    })),
    drawCalls: info.calls,
    triangles: info.triangles
  };
}

export function debugSpawn(game, type, dist = 16, side = 0) {
  const p = game.player;
  const a = p.heading + side;
  return game.enemies.spawn(type, p.pos.x + Math.sin(a) * dist, p.pos.z + Math.cos(a) * dist, game.wave || 1);
}

export function debugSetWave(game, n) {
  if (game.state !== "PLAYING") game.startGame();
  game.enemies.clear();
  game.projectiles.clear();
  game.pickups.clear();
  game.timeScale = 1;
  game.beginWave(n);
}

export function debugSetHp(game, n) {
  const p = game.player;
  p.hp = Math.max(0, Math.min(p.stats.maxHp, n));
  p.alive = p.hp > 0;
  if (!p.alive) game.bus.emit("player:died");
}

export function installDebug(game) {
  const api = {
    state: () => captureState(game),
    debug: {
      spawn: (type, dist, side) => debugSpawn(game, type, dist, side),
      setWave: (n) => debugSetWave(game, n),
      killAll: () => game.enemies.killAll(),
      setHp: (n) => debugSetHp(game, n)
    },
    audio: game.audio,
    game
  };
  window.__game = api;
  return api;
}
