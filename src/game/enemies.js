// 敌人与 Boss：生成、AI、接触判定、碰撞分离、受伤与死亡。
import * as THREE from "three";
import { CFG } from "../config.js";
import { enemyScale, splashDamage } from "../sim/combat/damage.js";
import { BRAINS } from "../sim/ai/index.js";
import { bossBrain } from "../sim/ai/boss/controller.js";
import { PALETTE, toonMat, toonVertexMat, setFlash } from "../render/toon.js";
import {
  buildDrone, buildBuggy, buildKamikaze, buildMortar, buildBoss,
  rotorGeometry, rotorDiscGeometry, wheelGeometry, SpinPool, DRONE_ROTORS
} from "../render/models.js";

const HP = Math.PI / 2;
const MAX_UNITS = 28;
const CHAINABLE = { drone: true, buggy: true, mortar: true };

const _m = new THREE.Matrix4();
const _l = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);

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
    this.game = game;
    this.list = [];
    this.timers = [];
    this._dead = false;
    this.group = new THREE.Group();
    game.scene.add(this.group);
    this._ai = this._makeAi();
    this.templates = {
      drone: buildDrone(),
      buggy: buildBuggy(),
      kamikaze: buildKamikaze(),
      mortar: buildMortar(),
      boss: buildBoss()
    };
    const E = PALETTE.enemy;
    this.rotors = new SpinPool(rotorGeometry(), toonMat(0xcfc7dd), MAX_UNITS * 4).addTo(game.scene);
    this.rotorDiscs = new SpinPool(rotorDiscGeometry(), new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false
    }), MAX_UNITS * 4).addTo(game.scene);
    this.rotorDiscs.main.renderOrder = 3;
    this.wheels = new SpinPool(wheelGeometry(0x2b2540, E.accent, E.dark), toonVertexMat(), MAX_UNITS * 4, 0.05).addTo(game.scene);
    this.wheels.main.castShadow = true;

    // Boss 冲撞预警线
    const line = new THREE.PlaneGeometry(1, 1);
    line.rotateX(-HP);
    this.chargeLine = new THREE.Mesh(line, new THREE.MeshBasicMaterial({
      color: PALETTE.fx.warn, transparent: true, opacity: 0.4, depthWrite: false
    }));
    this.chargeLine.visible = false;
    this.chargeLine.renderOrder = 2;
    game.scene.add(this.chargeLine);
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
      fireBullet: (from, to, speed, damage, blast) => game.projectiles.fireBullet(from, to, speed, damage, blast),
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
    this.group.add(model);
    this.list.push(e);
    return e;
  }

  // ---------- 每帧 ----------

  update(dt) {
    const p = this.game.player;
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
    this._contacts(p);
    this._separate(p);
    if (this._dead) {
      this.list = this.list.filter((e) => e.alive);
      this._dead = false;
    }
    this._render(dt);
  }

  // ---------- 接触判定（碰撞分离之前） ----------

  _contacts(p) {
    const g = this.game;
    for (let i = 0; i < this.list.length; i++) {
      const e = this.list[i];
      if (!e.alive) continue;
      const d = Math.hypot(e.x - p.pos.x, e.z - p.pos.z);
      if (e.type === "kamikaze") {
        if (d < e.r + p.radius + e.def.contactMargin) this._kamikazeBlast(e, p);
      } else if (e.type === "boss" && e.boss.phase === "charge" && !e.boss.hit) {
        const c = e.def.charge;
        if (d < e.r + p.radius + c.margin) {
          e.boss.hit = true;
          if (p.alive) {
            g.hurtPlayer(c.damage * e.dmgMul, e.x, e.z);
            if (d > 1e-3) p.knock((p.pos.x - e.x) / d, (p.pos.z - e.z) / d, c.knockback);
          }
          g.camera.addTrauma(0.6);
        }
      }
    }
  }

  _kamikazeBlast(e, p) {
    const g = this.game;
    const def = e.def;
    if (p.alive) g.hurtPlayer(def.blastDamage * e.dmgMul, e.x, e.z);
    e.selfDestruct = true;
    this.kill(e, { depth: 0 });
  }

  // ---------- 碰撞分离 ----------

  _separate(p) {
    const g = this.game;
    const list = this.list;
    const heavy = (e) => e.type === "boss" || e.type === "mortar";
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive || a.type === "drone") continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (!b.alive || b.type === "drone") continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const min = a.r + b.r;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 0.001;
        const push = min - d;
        const wa = heavy(a) ? 0 : 1;
        const wb = heavy(b) ? 0 : 1;
        if (wa + wb === 0) continue;
        const nx = dx / d;
        const nz = dz / d;
        a.x -= nx * push * (wa / (wa + wb));
        a.z -= nz * push * (wa / (wa + wb));
        b.x += nx * push * (wb / (wa + wb));
        b.z += nz * push * (wb / (wa + wb));
      }
    }
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive) continue;
      const exempt = e.type === "drone" || e.type === "kamikaze" || (e.type === "boss" && e.boss.phase === "charge");
      if (!exempt) {
        const dx = e.x - p.pos.x;
        const dz = e.z - p.pos.z;
        const min = e.r + p.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min) {
          const d = Math.sqrt(d2) || 0.001;
          const push = min - d;
          if (e.type === "boss") {
            // Boss 推不动：把玩家挤开
            p.pos.x -= (dx / d) * push;
            p.pos.z -= (dz / d) * push;
            g.world.resolve(p.pos, p.radius);
          } else {
            e.x += (dx / d) * push;
            e.z += (dz / d) * push;
          }
        }
      }
      g.world.resolve(e, e.r);
    }
  }

  // ---------- 受伤与死亡 ----------

  damage(e, amount, opts = {}) {
    if (!e.alive) return false;
    const g = this.game;
    e.hp -= amount;
    e.flash = 0.09;
    g.vfx.floatText({ x: e.x, y: e.y, z: e.z }, String(Math.round(amount)), amount >= 40 ? "big" : "dmg");
    g.sfx("hit");
    if (e.hp <= 0) {
      this.kill(e, opts);
      return true;
    }
    return false;
  }

  knockback(e, dx, dz, impulse) {
    if (!e.alive) return;
    const k = e.type === "boss" ? 0.1 : e.type === "mortar" ? 0 : 1;
    e.kx += dx * impulse * k;
    e.kz += dz * impulse * k;
  }

  // 范围爆炸，只伤敌人
  blast(x, z, radius, damage, depth, exclude) {
    const list = this.list.slice();
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e === exclude) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      const dmg = splashDamage(damage, Math.max(0, d - e.r), radius);
      if (dmg > 0) this.damage(e, dmg, { x, z, depth: depth + 1, source: "blast" });
    }
  }

  kill(e, opts = {}) {
    if (!e.alive) return;
    const g = this.game;
    const st = g.player.stats;
    const boss = e.type === "boss";
    e.alive = false;
    this._dead = true;
    this.group.remove(e.model);
    if (boss) e.boss.phase = "dead";
    g.vfx.burst({ x: e.x, y: e.y, z: e.z }, boss ? 3 : Math.max(0.8, e.r * 0.95));
    g.camera.addTrauma(boss ? 0.9 : 0.25);
    g.sfx(boss ? "explodeBig" : "explode");

    if (!e.selfDestruct) {
      const before = g.score.value;
      g.score.addKill(boss ? e.def.score * e.tier : e.def.score);
      g.vfx.floatText({ x: e.x, y: e.y + 0.8, z: e.z }, "+" + (g.score.value - before), "score");
      if (st.killHeal > 0 && g.player.alive) {
        const h = g.player.heal(st.killHeal);
        if (h > 0) g.vfx.floatText({ x: g.player.pos.x, y: 1, z: g.player.pos.z }, "+" + Math.round(h), "heal");
      }
      if (g.pickups) g.pickups.dropFrom(e);
    }

    if (boss) {
      for (let k = 0; k < 4; k++) {
        this.timers.push({
          t: 0.16 * (k + 1),
          fn: () => {
            g.vfx.burst({ x: e.x + (Math.random() - 0.5) * 6, y: 1.5, z: e.z + (Math.random() - 0.5) * 6 }, 1.6);
            g.sfx("explode");
          }
        });
      }
      return;
    }
    if (e.type === "kamikaze") {
      // 自爆车被击毁：对周围敌人 40
      this.blast(e.x, e.z, e.def.blastRadius, e.def.deathBlastDamage, 0, e);
    } else if (st.chainLevel > 0 && CHAINABLE[e.type] && (opts.depth || 0) < CFG.upgrades.chainMaxDepth) {
      g.vfx.burst({ x: e.x, y: e.y, z: e.z }, 0.9);
      this.blast(e.x, e.z, st.chainRadius, st.chainDamage, opts.depth || 0, e);
    }
  }

  killAll() {
    for (const e of this.list.slice()) if (e.alive) this.kill(e, {});
    this.list = [];
    this._dead = false;
    this._render(0);
  }

  // ---------- 渲染同步 ----------

  _render(dt) {
    this.rotors.begin();
    this.rotorDiscs.begin();
    this.wheels.begin();
    let lineOn = false;
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive) continue;
      const m = e.model;
      const f = e.flash > 0;
      if (f !== e.flashing) {
        setFlash(m, f);
        e.flashing = f;
      }

      if (e.type === "drone") {
        e.y = e.def.height + Math.sin(e.age * 2.4) * 0.14;
        m.position.set(e.x, e.y, e.z);
        m.rotation.set(Math.sin(e.age * 1.7) * 0.06, e.aim, Math.sin(e.age * 2.3) * 0.08);
        m.updateMatrix();
        e.spin += dt * 38;
        for (let k = 0; k < DRONE_ROTORS.length; k++) {
          const o = DRONE_ROTORS[k];
          _e.set(0, e.spin * (o[0] * o[2] > 0 ? 1 : -1), 0);
          _l.compose(_p.set(o[0], o[1], o[2]), _q.setFromEuler(_e), _one);
          _m.multiplyMatrices(m.matrix, _l);
          this.rotors.push(_m);
          this.rotorDiscs.push(_m);
        }
      } else if (e.type === "buggy" || e.type === "kamikaze") {
        const w = this.templates[e.type].parts.wheels;
        m.position.set(e.x, 0, e.z);
        m.rotation.set(0, e.heading, 0);
        m.updateMatrix();
        e.spin += (Math.hypot(e.vx, e.vz) * dt) / w.r;
        _s.set(w.w, w.r, w.r);
        for (let k = 0; k < w.slots.length; k++) {
          const s = w.slots[k];
          _e.set(e.spin, 0, 0);
          _l.compose(_p.set(s[0], s[1], s[2]), _q.setFromEuler(_e), _s);
          this.wheels.push(_m.multiplyMatrices(m.matrix, _l));
        }
        if (e.gun) e.gun.rotation.y = e.aim - e.heading;
      } else if (e.type === "mortar") {
        m.position.set(e.x, 0, e.z);
        m.rotation.set(0, e.aim, 0);
        if (e.tube) e.tube.position.y = 0.85 - e.recoil * 0.16;
      } else {
        const b = e.boss;
        const shake = b.phase === "warn" ? Math.sin(e.age * 70) * 0.07 : 0;
        m.position.set(e.x + shake, 0, e.z);
        m.rotation.set(0, e.heading, 0);
        if (e.turret) e.turret.rotation.y = e.aim - e.heading;
        if (b.phase === "warn") {
          const len = e.def.charge.speed * e.def.charge.duration;
          this.chargeLine.position.set(e.x + b.dx * (len / 2), 0.1, e.z + b.dz * (len / 2));
          this.chargeLine.rotation.y = Math.atan2(b.dx, b.dz);
          this.chargeLine.scale.set(e.r * 2, 1, len);
          this.chargeLine.material.opacity = 0.3 + 0.2 * Math.sin(e.age * 22);
          lineOn = true;
        }
      }
    }
    this.rotors.end();
    this.rotorDiscs.end();
    this.wheels.end();
    this.chargeLine.visible = lineOn;
  }

  clear() {
    for (const e of this.list) this.group.remove(e.model);
    this.list = [];
    this.timers = [];
    this._dead = false;
    this.chargeLine.visible = false;
    this._render(0);
  }
}
