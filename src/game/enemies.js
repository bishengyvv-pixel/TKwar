// 敌人与 Boss：生成、表现同步与生命周期编排（AI / 碰撞 / 伤害逻辑在 sim 层）。
import * as THREE from "three";
import { CFG } from "../config.js";
import { enemyScale } from "../sim/combat/damage.js";
import { BRAINS } from "../sim/ai/index.js";
import { bossBrain } from "../sim/ai/boss/controller.js";
import { contacts } from "../sim/collision/contacts.js";
import { separate } from "../sim/collision/separate.js";
import { damage as damageEnemy, knockback as knockbackEnemy, blast as blastEnemies } from "../sim/combat/hit.js";
import { killEnemy } from "../sim/combat/kill.js";
import { EnemyView } from "./enemies/view.js";
import { buildDrone, buildBuggy, buildKamikaze, buildMortar, buildBoss } from "../render/models/index.js";

// 共享几何与材质的深拷贝（不经过 userData 的 JSON 序列化）
function cloneNode(src) {
  let dst;
  if (src.isMesh) {
    dst = new THREE.Mesh(src.geometry, src.material);
    dst.castShadow = src.castShadow;
    dst.receiveShadow = src.receiveShadow;
  } else {
    dst = new THREE.Group();
  }
  dst.name = src.name;
  dst.position.copy(src.position);
  dst.rotation.copy(src.rotation);
  dst.scale.copy(src.scale);
  for (let i = 0; i < src.children.length; i++) dst.add(cloneNode(src.children[i]));
  return dst;
}

export class EnemyManager {
  constructor(game) {
    // 端口工厂仍需要完整的 game 句柄（弹道、计分、特效、相机都在它上面）
    this.game = game;
    this.player = game.player;
    this.world = game.world;
    this.list = [];
    this.timers = [];
    this._dead = false;
    this._ai = this._makeAi();
    this._combat = this._makeCombat();
    this.templates = {
      drone: buildDrone(),
      buggy: buildBuggy(),
      kamikaze: buildKamikaze(),
      mortar: buildMortar(),
      boss: buildBoss()
    };
    this.view = new EnemyView(game, this.templates);
  }

  // AI 上下文：把 world / player / 弹道 / 特效以端口形式注入纯逻辑 AI，AI 不直接摸 game
  _makeAi() {
    const game = this.game;
    const muzzle = new THREE.Vector3();
    return {
      get player() { return game.player; },
      get world() { return game.world; },
      get vfx() { return game.vfx; },
      sfx: (name) => game.sfx(name),
      fireBullet: (from, to, speed, damage, blast, kind, pen, source) => game.projectiles.fireBullet(from, to, speed, damage, blast, kind, pen, source),
      fireMortar: (from, tx, tz, flight, radius, damage) => game.projectiles.fireMortar(from, tx, tz, flight, radius, damage),
      barrelBlast: (x, z) => game.projectiles._barrelBlast(x, z),
      spawn: (type, x, z, wave) => this.spawn(type, x, z, wave),
      // Boss 炮口的世界坐标（模型矩阵在这帧可能刚更新，先强制刷新）
      muzzle(e, k) {
        e.model.updateMatrixWorld(true);
        const obj = e.model.getObjectByName(k % 2 ? "muzzle1" : "muzzle0");
        obj.getWorldPosition(muzzle);
        return { x: muzzle.x, y: muzzle.y, z: muzzle.z };
      },
      muzzleFlash: (pos, dir, size) => game.vfx.muzzleFlash(pos, dir, size)
    };
  }

  // 战斗上下文：伤害/死亡/连锁的副作用以端口注入，sim 层不直接摸 game
  _makeCombat() {
    const game = this.game;
    return {
      get player() { return game.player; },
      get score() { return game.score; },
      get vfx() { return game.vfx; },
      get pickups() { return game.pickups; },
      hurtPlayer: (n, x, z, opts) => game.hurtPlayer(n, x, z, opts),
      trauma: (n) => game.camera.addTrauma(n),
      sfx: (name) => game.sfx(name),
      removeModel: (model) => this.view.remove(model),
      wreck: (e) => this.view.wreck(e),
      markDead: () => { this._dead = true; },
      defer: (t, fn) => this.timers.push({ t, fn }),
      kill: (e, opts) => this.kill(e, opts),
      blast: (x, z, radius, dmg, depth, exclude) => this.blast(x, z, radius, dmg, depth, exclude),
      damage: (e, amount, opts) => this.damage(e, amount, opts)
    };
  }

  get count() {
    return this.list.length;
  }

  get aliveCount() {
    let n = 0;
    for (let i = 0; i < this.list.length; i++) if (this.list[i].alive) n++;
    return n;
  }

  spawn(type, x, z, wave) {
    const g = this.game;
    const def = CFG.enemies[type];
    const boss = type === "boss";
    const tier = boss ? Math.max(1, Math.round(wave / 5)) : 1;
    const scale = boss ? { hp: 1, dmg: 1 + def.dmgPerTier * (tier - 1) } : enemyScale(wave);
    const model = cloneNode(this.templates[type].root);
    const hp = (boss ? def.hpBase + def.hpPerTier * (tier - 1) : def.hp) * scale.hp;
    const toPlayer = Math.atan2(g.player.pos.x - x, g.player.pos.z - z);
    const e = {
      type, def, tier, wave,
      x, z, y: type === "drone" ? def.height : 0,
      // 命中用的垂直带：无人机悬停高度是身体中心，按 ±半高；地面单位从 0 到车高
      y0: type === "drone" ? def.height - def.bodyH / 2 : 0,
      y1: type === "drone" ? def.height + def.bodyH / 2 : def.bodyH,
      r: def.radius,
      hp, maxHp: hp, dmgMul: scale.dmg,
      alive: true, model, flash: 0, flashing: false, age: Math.random() * 3,
      heading: toPlayer, aim: toPlayer,
      vx: 0, vz: 0, kx: 0, kz: 0,
      fire: def.fireInterval ? def.fireInterval * (0.4 + Math.random() * 0.6) : 0,
      burst: 0, burstTimer: 0,
      orbitDir: Math.random() < 0.5 ? 1 : -1,
      orbitR: def.orbitMin !== undefined
        ? (def.orbitMin + def.orbitMax) / 2 + (Math.random() * 2 - 1) * (def.orbitMax - def.orbitMin) * 0.35
        : 0,
      stuck: 0, detour: 0, detourDir: 1,
      recoil: 0, spin: Math.random() * 6.28,
      selfDestruct: false,
      boss: boss ? { phase: "volley", t: 0, volley: 0, dx: 0, dz: 1, hit: false, summoned: false, summon: def.summon.interval } : null,
      tube: null, gun: null, turret: null
    };
    if (type === "mortar") e.tube = model.getObjectByName("tube");
    if (type === "buggy") e.gun = model.getObjectByName("gun");
    if (boss) e.turret = model.getObjectByName("turret");
    model.position.set(x, e.y, z);
    model.rotation.y = e.heading;
    this.view.add(model);
    this.list.push(e);
    return e;
  }

  // ---------- 每帧 ----------

  update(dt) {
    const p = this.player;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      t.t -= dt;
      if (t.t <= 0) {
        this.timers.splice(i, 1);
        t.fn();
      }
    }
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive) continue;
      e.age += dt;
      if (e.flash > 0) e.flash -= dt;
      if (e.type === "boss") bossBrain(e, dt, this._ai);
      else BRAINS[e.type](e, dt, this._ai);
    }
    contacts(this.list, p, this._combat);
    separate(this.list, p, this.world);
    if (this._dead) {
      this.list = this.list.filter((e) => e.alive);
      this._dead = false;
    }
    this.view.render(dt, this.list);
  }

  // ---------- 受伤与死亡（逻辑在 sim/combat，副作用经 _combat 端口） ----------

  damage(e, amount, opts = {}) {
    return damageEnemy(e, amount, opts, this._combat);
  }

  knockback(e, dx, dz, impulse) {
    knockbackEnemy(e, dx, dz, impulse);
  }

  // 范围爆炸，只伤敌人
  blast(x, z, radius, damage, depth, exclude) {
    blastEnemies(this.list, x, z, radius, damage, depth, exclude, this._combat);
  }

  kill(e, opts = {}) {
    killEnemy(e, opts, this._combat);
  }

  killAll() {
    for (const e of this.list.slice()) if (e.alive) this.kill(e, {});
    this.list = [];
    this._dead = false;
    this.view.render(0, this.list);
  }

  clear() {
    for (const e of this.list) this.view.remove(e.model);
    if (this.game.wrecks) this.game.wrecks.clear();
    this.list = [];
    this.timers = [];
    this._dead = false;
    this.view.chargeLine.visible = false;
    this.view.render(0, this.list);
  }
}
