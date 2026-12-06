// HUD view-model：把 game 的内部状态压成一组"只读、可直接喂给 widget"的值。
// 纯函数：不碰 DOM、不碰 canvas，可以在 node 里单测；对象复用，热路径零分配。
import { CFG } from "../../config.js";
import { wrapAngle } from "../../core/math.js";
import { clamp01, formatInt } from "./format.js";
import { MODULES } from "../../sim/player/modules.js";

// 模块条顺序与短名（HUD 只显示这 4 个可失效模块）
export const MODULE_ROWS = [
  { id: "trackL", short: "履带L" },
  { id: "trackR", short: "履带R" },
  { id: "engine", short: "引擎" },
  { id: "turretRing", short: "炮塔环" }
];

export function createHudModel() {
  return {
    wave: 0,
    remaining: 0,
    lowHp: false,
    hp: { ratio: 0, hp: 0, maxHp: 0, text: "", low: false, mid: false },
    shield: { visible: false, progress: 0, ready: false, text: "" },
    boss: { visible: false, ratio: 0, name: "" },
    score: { value: 0, text: "0", combo: 0, multiplier: 1, comboRatio: 0, comboText: "×1.00", hiText: "" },
    reload: { progress: 1, ready: true, text: "" },
    // 机枪弹链：ratio 剩余比例，text 剩余发数或换弹提示
    mg: { ratio: 1, text: "", low: false, reloading: false },
    // 玩家投影准星（外层大环）：瞄准点投影到屏幕的百分比坐标
    aim: { x: 50, y: 50, on: true },
    // 炮塔朝向准星（内层小环）：屏幕百分比坐标（0–100）。on=false 时隐藏。
    gun: { x: 50, y: 50, on: false, aligned: false },
    // 模块条：4 条，ratio 剩余结构、broken 失效
    modules: MODULE_ROWS.map((r) => ({ id: r.id, short: r.short, ratio: 1, broken: false })),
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
  // 9 秒装填必须给秒数，否则玩家会以为卡死
  const left = Math.max(0, p.reload);
  out.reload.text = out.reload.ready ? "主炮" : left >= 10 ? left.toFixed(0) + "s" : left.toFixed(1) + "s";

  const ammoMax = p.mgAmmoMax || 1;
  const ammo = p.mgAmmo === undefined ? ammoMax : p.mgAmmo;
  out.mg.ratio = clamp01(ammo / ammoMax);
  out.mg.reloading = !!p.mgReloading;
  out.mg.low = !out.mg.reloading && ammo <= ammoMax * 0.25;
  out.mg.text = out.mg.reloading
    ? "换弹 " + Math.max(0, p.mgReload || 0).toFixed(1) + "s"
    : String(Math.ceil(ammo));
  // 2 / 3 切换的是哪一挺机枪，标签要跟着变
  out.mg.mode = p.mgMode === "aa" ? "aa" : "coax";
  out.mg.label = out.mg.mode === "aa" ? "机枪 防空" : "机枪 同轴";

  // 外层大环 = 玩家瞄准点投影（屏幕正中那条视线在 y=aimPlaneY 上的落点）。
  if (!out.aim) out.aim = { x: 50, y: 50, on: true };
  out.aim.x = 50;
  out.aim.y = 50;
  out.aim.on = true;
  // 内层小环 = 炮口实际朝向：沿炮塔朝向取一个与瞄准距离相当的参考点再投影。
  // 炮塔转速有限，这个点会落后于玩家准星，两者重合成一线时开火最准。
  if (!out.gun) out.gun = { x: 50, y: 50, on: false, aligned: false };
  out.gun.on = false;
  out.gun.aligned = false;
  const aim = p.aim;
  const cam = game.camera;
  if (aim && typeof cam.worldToScreen === "function") {
    const ok = cam.worldToScreen(aim.x, aim.y === undefined ? CFG.player.aimPlaneY : aim.y, aim.z, out.aim);
    out.aim.on = !!ok;
    if (!ok) {
      out.aim.x = 50;
      out.aim.y = 50;
    }
  }
  if (aim && typeof p.turretYaw === "number" && typeof cam.worldToScreen === "function") {
    const ax = aim.x - p.pos.x;
    const az = aim.z - p.pos.z;
    const horiz = Math.hypot(ax, az);
    // 近机位下瞄准点会缩到 6 单位左右；下限取 6，让炮塔环与真值贴合又不至于贴脸乱跳
    let gunDist = horiz;
    if (!(gunDist > 6)) gunDist = 6;
    if (gunDist > 90) gunDist = 90;
    const gyaw = p.turretYaw;
    const gpitch = p.gunPitch || 0;
    const cp = Math.cos(gpitch);
    const gx = p.pos.x + Math.sin(gyaw) * gunDist * cp;
    const gy = CFG.player.muzzleY + Math.sin(gpitch) * gunDist;
    const gz = p.pos.z + Math.cos(gyaw) * gunDist * cp;
    const gOn = cam.worldToScreen(gx, gy, gz, out.gun);
    out.gun.on = gOn && out.gun.x > -8 && out.gun.x < 108 && out.gun.y > -8 && out.gun.y < 108;
    // 双轴对齐：只看偏航时，炮管明明还压着就会变黄
    const dYaw = Math.abs(wrapAngle(gyaw - Math.atan2(ax, az)));
    const wantPitch = horiz >= 3 ? Math.atan2((aim.y === undefined ? CFG.player.aimPlaneY : aim.y) - CFG.player.muzzleY, horiz) : 0;
    out.gun.aligned = dYaw < 0.05 && Math.abs(gpitch - wantPitch) < 0.035;
  }

  out.field.yaw = game.camera.yaw;
  out.field.x = p.pos.x;
  out.field.z = p.pos.z;
  out.field.heading = p.heading;

  const mods = p.modules;
  if (mods) {
    for (let i = 0; i < out.modules.length; i++) {
      const row = out.modules[i];
      const st = mods.list[row.id];
      row.ratio = st && st.max ? clamp01(st.hp / st.max) : 1;
      row.broken = !!(st && st.broken);
      row.name = MODULES[row.id] ? MODULES[row.id].name : row.short;
    }
  }

  out.enemies = game.enemies.list;
  out.pickups = game.pickups.items;
  out.lowHp = !!game.lowHp;
  return out;
}
