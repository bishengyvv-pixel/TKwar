// 菜单：标题、暂停、升级三选一、结算。
import { UPGRADES, EMERGENCY, levelOf } from "../game/upgrades.js";
import { formatInt } from "./hud/index.js";

function $(id) {
  return document.getElementById(id);
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ":" + (r < 10 ? "0" : "") + r;
}

export class Menus {
  constructor(game) {
    this.save = game.save;
    this.player = game.player;
    this.choose = (id) => game.chooseUpgrade(id);
    this.els = {
      title: $("menu-title"),
      pause: $("menu-pause"),
      upgrade: $("menu-upgrade"),
      over: $("menu-over")
    };
    this.cards = $("cards");
    this.titleHi = $("title-hi");
    this.over = {
      score: $("over-score"),
      wave: $("over-wave"),
      kills: $("over-kills"),
      acc: $("over-acc"),
      time: $("over-time"),
      combo: $("over-combo"),
      best: $("over-best"),
      record: $("over-record")
    };
    const on = (id, fn) => {
      const node = $(id);
      if (!node) return;
      node.addEventListener("click", (e) => {
        e.preventDefault();
        node.blur();
        game.audio.unlock();
        game.sfx("ui");
        fn();
      });
    };
    on("btn-start", () => game.startGame());
    // 受击测试台：16-hitlab.md，入口由 bootstrap 挂到 game.enterBench
    on("btn-bench", () => { if (game.enterBench) game.enterBench(); });
    on("btn-resume", () => game.resume());
    on("btn-restart", () => game.startGame());
    on("btn-quit", () => game.toTitle());
    on("btn-again", () => game.startGame());
    on("btn-title", () => game.toTitle());
    this.hideAll();
  }

  show(name) {
    this.hideAll();
    const el = this.els[name];
    if (el) el.classList.remove("hidden");
  }

  hideAll() {
    for (const k in this.els) this.els[k].classList.add("hidden");
    // 避免隐藏的按钮残留焦点，空格键误触发
    const a = document.activeElement;
    if (a && a !== document.body && a.blur) a.blur();
  }

  showTitle() {
    const s = this.save;
    this.titleHi.textContent = s.highScore > 0
      ? "最高分 " + formatInt(s.highScore) + " · 最好成绩 第 " + s.bestWave + " 波"
      : "还没有记录，来打第一仗";
    this.show("title");
  }

  showUpgrade(choices) {
    const levels = this.player.levels;
    this.cards.textContent = "";
    for (let i = 0; i < choices.length; i++) {
      const id = choices[i];
      const emergency = id === EMERGENCY.id;
      const def = emergency ? EMERGENCY : UPGRADES.find((u) => u.id === id);
      const lv = levelOf(levels, id);
      const card = document.createElement("button");
      card.type = "button";
      card.className = "card";
      card.dataset.id = id;
      const key = document.createElement("div");
      key.className = "card-key";
      key.textContent = String(i + 1);
      const icon = document.createElement("div");
      icon.className = "card-icon";
      icon.textContent = def.icon;
      const name = document.createElement("div");
      name.className = "card-name";
      name.textContent = def.name;
      const level = document.createElement("div");
      level.className = "card-level";
      level.textContent = emergency ? "立即生效" : lv === 0 ? "新升级" : "等级 " + lv + " → " + (lv + 1);
      const desc = document.createElement("div");
      desc.className = "card-desc";
      desc.textContent = emergency ? def.describe() : def.describe(lv + 1);
      card.append(key, icon, name, level, desc);
      card.addEventListener("click", () => this.choose(id));
      this.cards.appendChild(card);
    }
    this.show("upgrade");
  }

  showGameOver(st) {
    const o = this.over;
    o.score.textContent = formatInt(st.score);
    o.wave.textContent = "第 " + st.wave + " 波";
    o.kills.textContent = String(st.kills);
    o.acc.textContent = Math.round(st.accuracy * 100) + "%";
    o.time.textContent = formatTime(st.time);
    o.combo.textContent = String(st.maxCombo);
    o.best.textContent = formatInt(st.best);
    o.record.classList.toggle("hidden", !st.record);
    this.show("over");
  }
}
