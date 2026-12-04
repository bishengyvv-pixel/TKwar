// 组合根：创建渲染、场景、各子系统，并把窗口事件接上。
// 只做装配与接线，不含玩法规则——规则在 sim/，状态切换在 state-machine.js。
import * as THREE from "three";
import { buildEnvironment } from "../render/env/index.js";
import { ChaseCamera } from "../render/camera.js";
import { Vfx } from "../render/vfx/index.js";
import { WreckView } from "./wreck.js";
import { Input } from "../core/input.js";
import { AudioSys } from "../core/audio.js";
import { makeRng } from "../core/rng.js";
import { createBus } from "../core/events.js";
import { readSeed } from "../core/seed.js";
import { World } from "./world.js";
import { Player } from "./player.js";
import { Score } from "../sim/score.js";
import { EnemyManager } from "./enemies.js";
import { Projectiles } from "./projectiles.js";
import { Pickups } from "./pickups.js";
import { Director } from "../sim/waves/director.js";
import { openStorage, loadSave } from "./storage.js";
import { Hud } from "../ui/hud/index.js";
import { Menus } from "../ui/menus.js";
import { LOST, showFatal, hideFatal } from "../ui/fatal.js";

export function createParts(game, canvas) {
  game.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  game.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  game.renderer.setSize(window.innerWidth, window.innerHeight, false);
  game.renderer.shadowMap.enabled = true;
  game.renderer.shadowMap.type = THREE.PCFShadowMap;

  game.scene = new THREE.Scene();
  game.env = buildEnvironment(game.scene);
  game.world = new World(game.env);
  game.camera = new ChaseCamera(window.innerWidth / window.innerHeight);
  game.input = new Input(canvas);
  game.storage = openStorage();
  game.save = loadSave(game.storage);
  game.audio = new AudioSys(game.save.muted);
  game.score = new Score();
  game.player = new Player(game);
  game.scene.add(game.player.model.root);
  game.vfx = new Vfx(game.scene);
  game.wrecks = new WreckView(game.scene, game.vfx);
  game.enemies = new EnemyManager(game);
  game.projectiles = new Projectiles(game);
  game.pickups = new Pickups(game);
  // 刷怪与升级抽取各用一个独立的随机源
  const seed = readSeed();
  game.director = new Director(game, makeRng(seed));
  game.upgradeRng = makeRng(Math.imul(seed, 2654435761) >>> 0);
  game.hud = new Hud(game);
  game.menus = new Menus(game);

  game.bus = createBus();
  game.player.projectiles = game.projectiles;
  game.player.vfx = game.vfx;
  game.state = "TITLE";
  game.phase = null;
  game.wave = 0;
  game.timeScale = 1;
  game.phaseT = 0;
  game.choices = [];
  game.upgradeAt = 0;
  game.lowHp = false;
  game.lowHpTimer = 0;
  game.autoPause = true;
  game.pauseAt = 0;
  game.contextLost = false;
  game.last = performance.now();
}

export function bindWindowEvents(game, canvas) {
  window.addEventListener("resize", () => game.resize());

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    game.contextLost = true;
    showFatal(LOST);
  });
  canvas.addEventListener("webglcontextrestored", () => {
    game.contextLost = false;
    game.last = performance.now();
    hideFatal();
  });

  document.addEventListener("visibilitychange", () => {
    // 页面隐藏时 rAF 停摆；恢复后不产生大步长，并自动暂停
    game.last = performance.now();
    if (document.hidden && game.autoPause) game.pause();
  });
  // 页面失焦时自动暂停（外壳在点击后补发的抖动失焦由 Input 过滤）
  game.input.onBlur = () => {
    if (game.autoPause) game.pause();
  };
  // 按 Esc 退出指针锁定时浏览器不一定把按键交给页面，这里补一次暂停
  game.input.onLockLost = () => {
    if (game.autoPause) game.pause();
  };

  const unlock = () => game.audio.unlock();
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}
