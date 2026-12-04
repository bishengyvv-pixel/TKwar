// 入口：Game 类、状态机（标题 / 战斗 / 暂停 / 升级 / 结算）、主循环与调试钩子。
import * as THREE from "three";
import { CFG } from "./config.js";
import { buildEnvironment } from "./render/environment.js";
import { ChaseCamera } from "./render/camera.js";
import { Vfx } from "./render/vfx.js";
import { Input } from "./core/input.js";
import { AudioSys } from "./core/audio.js";
import { makeRng } from "./core/rng.js";
import { World } from "./game/world.js";
import { Player } from "./game/player.js";
import { Score } from "./sim/score.js";
import { EnemyManager } from "./game/enemies.js";
import { Projectiles } from "./game/projectiles.js";
import { Pickups } from "./game/pickups.js";
import { Director } from "./sim/waves/director.js";
import { rollChoices, applyUpgrade } from "./game/upgrades.js";
import { loadSave, writeSave } from "./game/storage.js";
import { Hud } from "./ui/hud/index.js";
import { Menus } from "./ui/menus.js";
import { runLineup } from "./dev/lineup.js";

const NO_WEBGL = "当前浏览器不支持 WebGL，无法运行《沙海炮火》。请换用较新的 Chrome、Edge 或 Firefox，并确认已开启硬件加速。";
const LOST = "图形上下文丢失，正在等待浏览器恢复…";

function showFatal(msg) {
  const box = document.getElementById("fatal");
  const text = document.getElementById("fatal-msg");
  if (text) text.textContent = msg;
  if (box) box.classList.remove("hidden");
}

function hideFatal() {
  const box = document.getElementById("fatal");
  if (box) box.classList.add("hidden");
}

// ?nowebgl 仅用于验证提示面板
function webglAvailable() {
  if (location.search.indexOf("nowebgl") >= 0) return false;
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch (e) {
    return false;
  }
}

// ?seed=12345 固定随机源：冒烟测试与问题复现用；不传则按时间取种子
function readSeed() {
  const raw = new URLSearchParams(location.search).get("seed");
  if (raw !== null && raw !== "") {
    const n = Number(raw);
    if (Number.isFinite(n)) return n >>> 0;
  }
  return (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
}

// localStorage 不可用时退回内存存档，游戏照常
function openStorage() {
  try {
    const s = window.localStorage;
    s.setItem("sandsea-probe", "1");
    s.removeItem("sandsea-probe");
    return s;
  } catch (e) {
    const mem = new Map();
    return {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, String(v)); }
    };
  }
}

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.env = buildEnvironment(this.scene);
    this.world = new World(this.env);
    this.camera = new ChaseCamera(window.innerWidth / window.innerHeight);
    this.input = new Input(canvas);
    this.storage = openStorage();
    this.save = loadSave(this.storage);
    this.audio = new AudioSys(this.save.muted);
    this.score = new Score();
    this.player = new Player(this);
    this.scene.add(this.player.model.root);
    this.vfx = new Vfx(this.scene);
    this.enemies = new EnemyManager(this);
    this.projectiles = new Projectiles(this);
    this.pickups = new Pickups(this);
    // 刷怪与升级抽取各用一个独立的随机源
    const seed = readSeed();
    this.director = new Director(this, makeRng(seed));
    this.upgradeRng = makeRng(Math.imul(seed, 2654435761) >>> 0);
    this.hud = new Hud(this);
    this.menus = new Menus(this);

    this.state = "TITLE";
    this.phase = null;
    this.wave = 0;
    this.timeScale = 1;
    this.phaseT = 0;
    this.choices = [];
    this.upgradeAt = 0;
    this.lowHp = false;
    this.lowHpTimer = 0;
    this.autoPause = true;
    this.pauseAt = 0;
    this.contextLost = false;
    this.last = performance.now();

    window.addEventListener("resize", () => this.resize());
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.contextLost = true;
      showFatal(LOST);
    });
    canvas.addEventListener("webglcontextrestored", () => {
      this.contextLost = false;
      this.last = performance.now();
      hideFatal();
    });
    document.addEventListener("visibilitychange", () => {
      // 页面隐藏时 rAF 停摆；恢复后不产生大步长，并自动暂停
      this.last = performance.now();
      if (document.hidden && this.autoPause) this.pause();
    });
    // 页面失焦时自动暂停（外壳在点击后补发的抖动失焦由 Input 过滤）
    this.input.onBlur = () => {
      if (this.autoPause) this.pause();
    };
    // 按 Esc 退出指针锁定时浏览器不一定把按键交给页面，这里补一次暂停
    this.input.onLockLost = () => {
      if (this.autoPause) this.pause();
    };
    const unlock = () => this.audio.unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);

    this.toTitle();
    this._frame = (now) => this.frame(now);
    requestAnimationFrame(this._frame);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.resize(w / h);
  }

  sfx(name) {
    if (this.audio) this.audio.play(name);
  }

  // ---------- 状态切换 ----------

  _resetField() {
    this.enemies.clear();
    this.projectiles.clear();
    this.pickups.clear();
    this.vfx.clear();
    this.world.resetProps();
    this.player.reset();
    this.score = new Score();
    this.director.reset();
    this.lowHp = false;
    this.lowHpTimer = 0;
    this.choices = [];
    this.timeScale = 1;
  }

  toTitle() {
    this._resetField();
    this.state = "TITLE";
    this.phase = null;
    this.wave = 0;
    this.camera.snap(this.player);
    this.input.unlock();
    this.hud.show(false);
    this.menus.showTitle();
    document.body.classList.remove("playing");
  }

  startGame() {
    this._resetField();
    this.state = "PLAYING";
    this.camera.snap(this.player);
    this.input.lock();
    this.menus.hideAll();
    this.hud.show(true);
    document.body.classList.add("playing");
    this.audio.unlock();
    this.last = performance.now();
    this.beginWave(1);
  }

  // INTRO（横幅，不刷怪）→ ACTIVE
  beginWave(n) {
    this.wave = n;
    this.phase = "INTRO";
    this.phaseT = CFG.director.introTime;
    this.director.startWave(n);
    this.score.resetWaveFlags();
    this.world.resetProps();
    const boss = n % 5 === 0;
    this.hud.banner(
      boss ? "BOSS 来袭" : "第 " + n + " 波",
      boss ? "第 " + n + " 波 · 重装堡垒" : "消灭所有敌人",
      boss ? "boss" : "wave"
    );
    this.sfx(boss ? "bossAlarm" : "horn");
  }

  _updatePhase(real, dt) {
    if (this.phase === "INTRO") {
      this.phaseT -= real;
      if (this.phaseT <= 0) {
        this.phase = "ACTIVE";
        this.director.timer = 0;
      }
    } else if (this.phase === "ACTIVE") {
      this.director.update(dt);
      if (this.director.remaining === 0) this._waveCleared();
    } else if (this.phase === "CLEAR") {
      this.phaseT -= real;
      if (this.phaseT <= 0) {
        this.timeScale = 1;
        this._openUpgrade();
      }
    } else if (this.phase === "DEATH") {
      this.phaseT -= real;
      if (this.phaseT <= 0) this._gameOver();
    }
  }

  _waveCleared() {
    const flawless = !this.score.waveDamaged;
    const before = this.score.value;
    this.score.addWaveClear(this.wave, flawless);
    const gain = this.score.value - before;
    this.phase = "CLEAR";
    this.phaseT = CFG.time.clearTime;
    this.timeScale = CFG.time.clearSlow;
    // 清场后不再有流弹伤人
    this.projectiles.clear();
    this.hud.banner(flawless ? "无伤清场" : "清场", "+" + gain + " 分", "clear");
    this.sfx("pickup");
  }

  _openUpgrade() {
    this.choices = rollChoices(this.player.levels, this.upgradeRng, 3);
    this.state = "UPGRADE";
    this.upgradeAt = performance.now();
    this.input.unlock();
    this.input.clear();
    document.body.classList.remove("playing");
    this.menus.showUpgrade(this.choices);
  }

  chooseUpgrade(id) {
    if (this.state !== "UPGRADE") return false;
    // 菜单刚出现的一瞬间不接受点击，避免误选
    if (performance.now() - this.upgradeAt < 350) return false;
    if (this.choices.indexOf(id) < 0) return false;
    const p = this.player;
    const prevShield = p.stats.shieldLevel;
    if (!applyUpgrade(p, id)) return false;
    p.syncUpgrades(prevShield);
    this.sfx("ui");
    this.state = "PLAYING";
    this.input.lock();
    this.menus.hideAll();
    document.body.classList.add("playing");
    this.beginWave(this.wave + 1);
    return true;
  }

  pause() {
    if (this.state !== "PLAYING") return;
    this.state = "PAUSED";
    this.pauseAt = performance.now();
    this.input.unlock();
    this.input.clear();
    document.body.classList.remove("playing");
    this.menus.show("pause");
  }

  resume() {
    if (this.state !== "PAUSED") return;
    this.state = "PLAYING";
    this.last = performance.now();
    this.input.lock();
    this.menus.hideAll();
    document.body.classList.add("playing");
    this.sfx("ui");
  }

  _gameOver() {
    this.state = "GAMEOVER";
    this.timeScale = 1;
    this.input.unlock();
    document.body.classList.remove("playing");
    const s = this.score;
    const record = s.value > this.save.highScore;
    this.save.highScore = Math.max(this.save.highScore, s.value);
    this.save.bestWave = Math.max(this.save.bestWave, this.wave);
    writeSave(this.storage, this.save);
    this.menus.showGameOver({
      score: s.value,
      wave: this.wave,
      kills: s.kills,
      accuracy: s.accuracy,
      time: s.time,
      maxCombo: s.maxCombo,
      best: this.save.highScore,
      record
    });
  }

  toggleMute() {
    this.save.muted = !this.save.muted;
    this.audio.setMuted(this.save.muted);
    writeSave(this.storage, this.save);
    this.hud.toast(this.save.muted ? "已静音" : "声音开启");
  }

  toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        const r = document.exitFullscreen();
        if (r && r.catch) r.catch(() => {});
      } else {
        const r = document.documentElement.requestFullscreen();
        if (r && r.catch) r.catch(() => {});
      }
    } catch (e) {
      // 浏览器不支持全屏时忽略
    }
  }

  _keys() {
    const inp = this.input;
    if (inp.pressed("KeyM")) this.toggleMute();
    if (inp.pressed("KeyF")) this.toggleFullscreen();
    if (inp.pressed("Escape") || inp.pressed("KeyP")) {
      if (this.state === "PLAYING") this.pause();
      // 刚因退出指针锁定而暂停时，同一下 Esc 不再立刻恢复
      else if (this.state === "PAUSED" && performance.now() - this.pauseAt > 250) this.resume();
    }
    if (this.state === "UPGRADE") {
      for (let i = 0; i < 3; i++) {
        if (inp.pressed("Digit" + (i + 1)) || inp.pressed("Numpad" + (i + 1))) {
          const id = this.choices[i];
          if (id) this.chooseUpgrade(id);
        }
      }
    } else if (this.state === "TITLE" || this.state === "GAMEOVER") {
      if (inp.pressed("Enter")) this.startGame();
    }
  }

  // ---------- 战斗接线 ----------

  // 对玩家造成伤害：护盾抵挡不算受伤
  hurtPlayer(amount, sx, sz) {
    const p = this.player;
    if (!p.alive || this.state !== "PLAYING") return 0;
    const dealt = p.takeDamage(amount);
    if (dealt > 0) {
      this.score.noteDamage();
      this.camera.addTrauma(Math.min(0.6, 0.2 + dealt * 0.012));
      this.vfx.floatText({ x: p.pos.x, y: 1, z: p.pos.z }, "-" + Math.round(dealt), "hurt");
      this.hud.hurtFrom(sx, sz);
      this.sfx("hurt");
      if (!p.alive) this.onPlayerDeath();
    } else if (p.absorbed) {
      this.vfx.shieldPop(p.pos);
      this.sfx("shield");
    }
    return dealt;
  }

  onPlayerDeath() {
    const p = this.player;
    this.vfx.burst({ x: p.pos.x, y: 0.5, z: p.pos.z }, 2.2);
    this.camera.addTrauma(1);
    this.sfx("explodeBig");
    this.hud.banner("装甲被击穿", "", "dead");
    this.phase = "DEATH";
    this.phaseT = CFG.time.deathTime;
    this.timeScale = CFG.time.deathSlow;
  }

  // 低装甲提示：跌破阈值时响一次，之后每 1.5 秒一次
  _lowHp(real) {
    const p = this.player;
    const low = p.alive && p.hp < p.stats.maxHp * CFG.pickup.lowHpThreshold;
    if (low) {
      this.lowHpTimer -= real;
      if (!this.lowHp || this.lowHpTimer <= 0) {
        this.sfx("lowHp");
        this.lowHpTimer = 1.5;
      }
    }
    this.lowHp = low;
  }

  // ---------- 主循环 ----------

  frame(now) {
    requestAnimationFrame(this._frame);
    if (this.contextLost) return;
    const real = Math.min((now - this.last) / 1000, CFG.time.maxDt);
    this.last = now;
    this._keys();

    if (this.state === "PLAYING") {
      this._updatePhase(real, real * this.timeScale);
    }
    const playing = this.state === "PLAYING";
    if (playing) {
      const dt = real * this.timeScale;
      this.camera.applyLook(this.input.lookDX, this.input.lookDY);
      this.player.update(dt, this.input, this.world);
      this.enemies.update(dt);
      this.projectiles.update(dt);
      this.pickups.update(dt);
      this.score.update(dt);
      this._lowHp(real);
    } else if (this.state === "TITLE") {
      this.player.idle(real);
    }

    // 暂停、升级、结算时模拟冻结
    const anim = playing || this.state === "TITLE" ? real : 0;
    const engineOn = playing && this.player.alive;
    this.audio.setEngine(engineOn ? Math.abs(this.player.speed) / CFG.player.maxSpeed : 0, engineOn);
    this.vfx.update(anim, this.camera.camera);
    if (this.state === "TITLE") this.camera.orbit(real, this.player);
    else if (playing) this.camera.update(real, this.player);
    this.env.setShadowCenter(this.player.model.root.position);
    this.env.update(anim, this.camera.camera);
    this.hud.update(anim);
    this.renderer.render(this.scene, this.camera.camera);
    this.input.endFrame();
  }

  // ---------- 调试 ----------

  state_() {
    const p = this.player;
    const info = this.renderer.info.render;
    return {
      state: this.state,
      phase: this.phase,
      wave: this.wave,
      timeScale: this.timeScale,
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
      score: this.score.value,
      combo: this.score.combo,
      multiplier: +this.score.multiplier.toFixed(2),
      shots: this.score.shots,
      hits: this.score.hits,
      kills: this.score.kills,
      accuracy: +this.score.accuracy.toFixed(3),
      remaining: this.director.remaining,
      queue: this.director.queue.length,
      choices: this.choices.slice(),
      levels: { ...p.levels },
      muted: this.save.muted,
      audio: this.audio.ctx ? this.audio.ctx.state : "none",
      enemies: this.enemies.list.map((e) => ({
        type: e.type,
        hp: Math.round(e.hp),
        x: +e.x.toFixed(1),
        z: +e.z.toFixed(1)
      })),
      drawCalls: info.calls,
      triangles: info.triangles
    };
  }

  debugSpawn(type, dist = 16, side = 0) {
    const p = this.player;
    const a = p.heading + side;
    return this.enemies.spawn(type, p.pos.x + Math.sin(a) * dist, p.pos.z + Math.cos(a) * dist, this.wave || 1);
  }

  debugSetWave(n) {
    if (this.state !== "PLAYING") this.startGame();
    this.enemies.clear();
    this.projectiles.clear();
    this.pickups.clear();
    this.timeScale = 1;
    this.beginWave(n);
  }

  debugSetHp(n) {
    const p = this.player;
    p.hp = Math.max(0, Math.min(p.stats.maxHp, n));
    p.alive = p.hp > 0;
    if (!p.alive) this.onPlayerDeath();
  }
}

function boot() {
  const btn = document.getElementById("fatal-btn");
  if (btn) btn.addEventListener("click", () => location.reload());
  if (location.search.indexOf("lineup") >= 0) {
    runLineup();
    return;
  }
  if (!webglAvailable()) {
    showFatal(NO_WEBGL);
    return;
  }
  let game;
  try {
    game = new Game(document.getElementById("game"));
  } catch (e) {
    showFatal("启动失败：" + (e && e.message ? e.message : e));
    return;
  }
  window.__game = {
    state: () => game.state_(),
    debug: {
      spawn: (type, dist, side) => game.debugSpawn(type, dist, side),
      setWave: (n) => game.debugSetWave(n),
      killAll: () => game.enemies.killAll(),
      setHp: (n) => game.debugSetHp(n)
    },
    game
  };
}

boot();
