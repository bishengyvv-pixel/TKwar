// HUD：装甲、护盾、波次与 Boss 血条、得分与连击、装填环、雷达、横幅、准星、受伤指示、低装甲红边。
import { CFG } from "../config.js";

const TAU = Math.PI * 2;
const RELOAD_R = 40;
const RELOAD_C = TAU * RELOAD_R;
const RADAR_SIZE = 168;
const RADAR_R = 76;
const RADAR_RANGE = 60;
const RADAR_COLORS = {
  drone: "#9be8f5",
  buggy: "#ff9f1c",
  kamikaze: "#ff4d3d",
  mortar: "#c77dff",
  boss: "#ff2d55"
};

function $(id) {
  return document.getElementById(id);
}

function setText(node, text) {
  if (node._t !== text) {
    node._t = text;
    node.textContent = text;
  }
}

function setWidth(node, ratio) {
  const v = Math.round(Math.max(0, Math.min(1, ratio)) * 1000) / 10;
  if (node._w !== v) {
    node._w = v;
    node.style.width = v + "%";
  }
}

function setClass(node, name, on) {
  const key = "_c_" + name;
  if (node[key] !== !!on) {
    node[key] = !!on;
    node.classList.toggle(name, !!on);
  }
}

export function formatInt(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export class Hud {
  constructor(game) {
    this.game = game;
    this.visible = false;
    this.root = $("hud");
    this.el = {
      armor: $("armor"),
      hpFill: $("hp-fill"),
      hpGhost: $("hp-ghost"),
      hpNum: $("hp-num"),
      shield: $("shield"),
      shieldFill: $("shield-fill"),
      shieldText: $("shield-text"),
      wave: $("wave-text"),
      remain: $("remain-text"),
      boss: $("boss"),
      bossName: $("boss-name"),
      bossFill: $("boss-fill"),
      score: $("score-text"),
      combo: $("combo"),
      comboText: $("combo-text"),
      comboFill: $("combo-fill"),
      hi: $("hi-text"),
      reload: $("reload"),
      reloadArc: $("reload-arc"),
      radar: $("radar"),
      banner: $("banner"),
      bannerMain: $("banner-main"),
      bannerSub: $("banner-sub"),
      cross: $("crosshair"),
      danger: $("danger"),
      toast: $("toast"),
      hurtLayer: $("hurt-dir")
    };
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.el.radar.width = RADAR_SIZE * dpr;
    this.el.radar.height = RADAR_SIZE * dpr;
    this.ctx = this.el.radar.getContext("2d");
    this.ctx.scale(dpr, dpr);
    this.el.reloadArc.style.strokeDasharray = String(RELOAD_C);
    this.ghost = 1;
    this.hurt = 0;
    this.bannerT = 0;
    this.toastT = 0;
    this.lastCombo = 0;
    this.arcs = [];
    for (let i = 0; i < 4; i++) {
      const node = document.createElement("div");
      node.className = "hurt-arc";
      this.el.hurtLayer.appendChild(node);
      this.arcs.push({ node, t: 0, x: 0, z: 0, on: false });
    }
    this.show(false);
  }

  show(on) {
    this.visible = !!on;
    this.root.classList.toggle("hidden", !on);
  }

  // 屏幕横幅：波次开始、清场、Boss、阵亡
  banner(main, sub = "", kind = "wave") {
    const b = this.el.banner;
    this.el.bannerMain.textContent = main;
    this.el.bannerSub.textContent = sub;
    b.className = "banner " + kind;
    void b.offsetWidth; // 重启入场动画
    b.classList.add("show");
    this.bannerT = 2.4;
  }

  toast(text) {
    this.el.toast.textContent = text;
    this.el.toast.classList.add("show");
    this.toastT = 1.4;
  }

  // 受伤方向指示：记录伤害来源的世界坐标
  hurtFrom(sx, sz) {
    this.hurt = Math.min(1, this.hurt + 0.6);
    let slot = this.arcs[0];
    for (let i = 0; i < this.arcs.length; i++) if (this.arcs[i].t < slot.t) slot = this.arcs[i];
    slot.t = 1.1;
    slot.x = sx;
    slot.z = sz;
  }

  update(dt) {
    if (!this.visible) return;
    const g = this.game;
    const p = g.player;
    const s = g.score;
    const st = p.stats;

    // 装甲条：白色残影缓慢追上实际值
    const ratio = st.maxHp > 0 ? p.hp / st.maxHp : 0;
    setWidth(this.el.hpFill, ratio);
    this.ghost = this.ghost < ratio ? ratio : Math.max(ratio, this.ghost - dt * 0.6);
    setWidth(this.el.hpGhost, this.ghost);
    setText(this.el.hpNum, Math.ceil(p.hp) + " / " + st.maxHp);
    setClass(this.el.armor, "low", ratio < CFG.pickup.lowHpThreshold);
    setClass(this.el.armor, "mid", ratio >= CFG.pickup.lowHpThreshold && ratio < 0.6);

    // 护盾
    const hasShield = st.shieldLevel > 0;
    setClass(this.el.shield, "hidden", !hasShield);
    if (hasShield) {
      setWidth(this.el.shieldFill, p.shieldProgress);
      setText(this.el.shieldText, p.shieldReady ? "就绪" : "充能 " + Math.ceil(Math.max(0, p.shieldTimer)) + " 秒");
      setClass(this.el.shield, "ready", p.shieldReady);
    }

    // 波次与剩余敌人
    setText(this.el.wave, "第 " + g.wave + " 波");
    setText(this.el.remain, "剩余敌人 " + g.director.remaining);

    // Boss 血条
    const list = g.enemies.list;
    let boss = null;
    for (let i = 0; i < list.length; i++) {
      if (list[i].alive && list[i].type === "boss") {
        boss = list[i];
        break;
      }
    }
    setClass(this.el.boss, "hidden", !boss);
    if (boss) {
      setWidth(this.el.bossFill, boss.hp / boss.maxHp);
      setText(this.el.bossName, "重装堡垒 · " + boss.tier + " 阶");
    }

    // 得分、连击与最高分
    setText(this.el.score, formatInt(s.value));
    setText(this.el.comboText, "×" + s.multiplier.toFixed(2));
    setClass(this.el.combo, "on", s.combo > 0);
    setWidth(this.el.comboFill, s.combo > 0 ? s.comboTimer / CFG.score.comboWindow : 0);
    if (s.combo > this.lastCombo) {
      this.el.combo.classList.remove("pop");
      void this.el.combo.offsetWidth;
      this.el.combo.classList.add("pop");
    }
    this.lastCombo = s.combo;
    setText(this.el.hi, "最高 " + formatInt(Math.max(g.save.highScore, s.value)));

    // 主炮装填环
    const rp = st.reload > 0 ? Math.max(0, Math.min(1, 1 - Math.max(0, p.reload) / st.reload)) : 1;
    const off = Math.round(RELOAD_C * (1 - rp));
    if (this.el.reloadArc._o !== off) {
      this.el.reloadArc._o = off;
      this.el.reloadArc.style.strokeDashoffset = String(off);
    }
    setClass(this.el.reload, "ready", rp >= 1);

    // 准星固定在屏幕中心（由样式居中），这里只更新装填就绪状态
    setClass(this.el.cross, "ready", rp >= 1);

    // 受伤红闪与低装甲红边
    this.hurt = Math.max(0, this.hurt - dt * 2.2);
    let danger = this.hurt;
    if (g.lowHp) danger = Math.max(danger, 0.42 + 0.2 * Math.sin(performance.now() * 0.008));
    const dv = Math.round(danger * 100) / 100;
    if (this._dv !== dv) {
      this._dv = dv;
      this.el.danger.style.opacity = String(dv);
    }

    // 受伤方向：相对镜头朝向的夹角，0 为正前方
    const yaw = g.camera.yaw;
    for (let i = 0; i < this.arcs.length; i++) {
      const a = this.arcs[i];
      if (a.t <= 0) {
        if (a.on) {
          a.on = false;
          a.node.style.opacity = "0";
        }
        continue;
      }
      a.t -= dt;
      const ang = Math.atan2(a.x - p.pos.x, a.z - p.pos.z) - yaw;
      a.node.style.transform = "rotate(" + (-ang).toFixed(3) + "rad)";
      a.node.style.opacity = String(Math.max(0, Math.min(1, a.t / 0.6)).toFixed(2));
      a.on = true;
    }

    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) this.el.banner.classList.remove("show");
    }
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) this.el.toast.classList.remove("show");
    }

    this._radar(p, list);
  }

  // 雷达：镜头正前方朝上，范围 60；圈外敌人贴边显示
  _radar(p, list) {
    const yaw = this.game.camera.yaw;
    const c = this.ctx;
    const R = RADAR_R;
    const k = R / RADAR_RANGE;
    c.clearRect(0, 0, RADAR_SIZE, RADAR_SIZE);
    c.save();
    c.translate(RADAR_SIZE / 2, RADAR_SIZE / 2);
    c.beginPath();
    c.arc(0, 0, R, 0, TAU);
    c.fillStyle = "rgba(26,20,48,0.74)";
    c.fill();
    c.save();
    c.clip();
    c.rotate(yaw);

    // 场地边界
    c.beginPath();
    c.arc(p.pos.x * k, p.pos.z * k, CFG.arena.radius * k, 0, TAU);
    c.strokeStyle = "rgba(255,210,63,0.7)";
    c.lineWidth = 2.5;
    c.stroke();

    // 维修包
    const items = this.game.pickups.items;
    c.fillStyle = "#7dff9a";
    c.strokeStyle = "#1a1430";
    c.lineWidth = 1.5;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.on) continue;
      const X = (p.pos.x - it.x) * k;
      const Y = (p.pos.z - it.z) * k;
      if (Math.hypot(X, Y) > R - 6) continue;
      c.beginPath();
      c.rect(X - 1.5, Y - 4.5, 3, 9);
      c.rect(X - 4.5, Y - 1.5, 9, 3);
      c.fill();
      c.stroke();
    }

    // 敌人
    const lim = R - 6;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive) continue;
      let X = (p.pos.x - e.x) * k;
      let Y = (p.pos.z - e.z) * k;
      const d = Math.hypot(X, Y);
      let far = false;
      if (d > lim) {
        X *= lim / d;
        Y *= lim / d;
        far = true;
      }
      const r = e.type === "boss" ? 6.5 : far ? 2.6 : 3.6;
      c.beginPath();
      c.arc(X, Y, r, 0, TAU);
      c.fillStyle = RADAR_COLORS[e.type] || "#ff5a5a";
      c.globalAlpha = far ? 0.6 : 1;
      c.fill();
      c.lineWidth = 1.5;
      c.strokeStyle = "#1a1430";
      c.stroke();
    }
    c.globalAlpha = 1;
    c.restore();

    // 距离环
    c.beginPath();
    c.arc(0, 0, R * 0.5, 0, TAU);
    c.strokeStyle = "rgba(255,241,214,0.22)";
    c.lineWidth = 1.5;
    c.stroke();

    // 车头箭头：相对镜头朝向，镜头正前方为上
    c.save();
    c.rotate(yaw - p.heading);
    c.beginPath();
    c.moveTo(0, -8);
    c.lineTo(6, 6);
    c.lineTo(0, 3);
    c.lineTo(-6, 6);
    c.closePath();
    c.fillStyle = "#ffd23f";
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = "#1a1430";
    c.stroke();
    c.restore();

    c.beginPath();
    c.arc(0, 0, R, 0, TAU);
    c.lineWidth = 5;
    c.strokeStyle = "#1a1430";
    c.stroke();
    c.restore();
  }
}
