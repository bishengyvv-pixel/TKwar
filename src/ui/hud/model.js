// HUD view-model：把 game 的内部状态压成一组"只读、可直接喂给 widget"的值。
// 纯函数：不碰 DOM、不碰 canvas，可以在 node 里单测；对象复用，热路径零分配。
import { CFG } from "../../config.js";
import { clamp01, formatInt } from "./format.js";

export function createHudModel() {
  return {
    wave: 0,
    remaining: 0,
    lowHp: false,
    hp: { ratio: 0, hp: 0, maxHp: 0, text: "", low: false, mid: false },
    shield: { visible: false, progress: 0, ready: false, text: "" },
    boss: { visible: false, ratio: 0, name: "" },
    score: { value: 0, text: "0", combo: 0, multiplier: 1, comboRatio: 0, comboText: "×1.00", hiText: "" },
    reload: { progress: 1, ready: true },
    field: { yaw: 0, x: 0, z: 0, heading: 0 },
    enemies: [],
    pickups: []
  };
}

// 场上第一个活着的 Boss；没有则返回 null
export function findBoss(list) {
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (e.alive && e.type === "boss") return e;
  }
  return null;
}

// 主炮装填进度：0 刚开火，1 可再次开火
export function reloadProgress(player) {
  const total = player.stats.reload;
  if (!(total > 0)) return 1;
  return clamp01(1 - Math.max(0, player.reload) / total);
}

export function buildHudModel(game, out = createHudModel()) {
  const p = game.player;
  const st = p.stats;
  const s = game.score;

  const ratio = st.maxHp > 0 ? clamp01(p.hp / st.maxHp) : 0;
  out.hp.ratio = ratio;
  out.hp.hp = p.hp;
  out.hp.maxHp = st.maxHp;
  out.hp.text = Math.ceil(p.hp) + " / " + st.maxHp;
  out.hp.low = ratio < CFG.pickup.lowHpThreshold;
  out.hp.mid = ratio >= CFG.pickup.lowHpThreshold && ratio < 0.6;

  const hasShield = st.shieldLevel > 0;
  out.shield.visible = hasShield;
  if (hasShield) {
    out.shield.progress = clamp01(p.shieldProgress);
    out.shield.ready = !!p.shieldReady;
    out.shield.text = p.shieldReady ? "就绪" : "充能 " + Math.ceil(Math.max(0, p.shieldTimer)) + " 秒";
  }

  out.wave = game.wave;
  out.remaining = game.director.remaining;

  const boss = findBoss(game.enemies.list);
  out.boss.visible = !!boss;
  if (boss) {
    out.boss.ratio = boss.maxHp > 0 ? clamp01(boss.hp / boss.maxHp) : 0;
    out.boss.name = "重装堡垒 · " + boss.tier + " 阶";
  }

  out.score.value = s.value;
  out.score.text = formatInt(s.value);
  out.score.combo = s.combo;
  out.score.multiplier = s.multiplier;
  out.score.comboText = "×" + s.multiplier.toFixed(2);
  out.score.comboRatio = s.combo > 0 ? clamp01(s.comboTimer / CFG.score.comboWindow) : 0;
  out.score.hiText = "最高 " + formatInt(Math.max(game.save.highScore, s.value));

  out.reload.progress = reloadProgress(p);
  out.reload.ready = out.reload.progress >= 1;

  out.field.yaw = game.camera.yaw;
  out.field.x = p.pos.x;
  out.field.z = p.pos.z;
  out.field.heading = p.heading;

  out.enemies = game.enemies.list;
  out.pickups = game.pickups.items;
  out.lowHp = !!game.lowHp;
  return out;
}
