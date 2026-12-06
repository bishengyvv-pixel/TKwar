// 弹道：玩家主炮与机枪、敌方子弹、迫击炮弹与预警圈（规则在 sim/projectiles，表现与实例池在 ProjectileView）。
import * as THREE from "three";
import { CFG } from "../config.js";
import { segmentCircleT } from "../core/math.js";
import { PALETTE } from "../render/toon.js";
import { ProjectileView } from "./projectiles/view.js";
import { stepShell, shellImpact } from "../sim/projectiles/shell.js";
import { barrelBlast } from "../sim/projectiles/barrel.js";
import { stepBullet } from "../sim/projectiles/bullet.js";
import { stepMortar } from "../sim/projectiles/mortar.js";

const _v = new THREE.Vector3();

export class Projectiles {
  constructor(game) {
    this.game = game;
    this.vfx = game.vfx;
    this.world = game.world;
    this.shells = [];
    this.bullets = [];
    this.mortars = [];
    this.pending = [];
    this.view = new ProjectileView(game);
    this._ctx = this._makeCtx();
  }

  // 规则层端口：弹道结算需要的世界查询、伤害入口与表现回调
  _makeCtx() {
    const game = this.game;
    return {
      get enemies() { return game.enemies ? game.enemies.list : []; },
      get props() { return game.world.alive; },
      get player() { return game.player; },
      get playerPos() { return game.player.pos; },
      get stats() { return game.player.stats; },
      get vfx() { return game.vfx; },
      arenaRadius: CFG.arena.radius,
      tracerColor: PALETTE.fx.enemyTracer,
      raycast: (ax, az, bx, bz, r, rocksOnly, yAt) => game.world.raycast(ax, az, bx, bz, r, rocksOnly, yAt),
      raycastRocks: (ax, az, bx, bz) => game.world.raycast(ax, az, bx, bz, 0, true),
      damage: (e, amount, opts) => game.enemies.damage(e, amount, opts),
      knockback: (e, dx, dz, impulse) => game.enemies.knockback(e, dx, dz, impulse),
      damageProp: (o) => game.world.damageProp(o),
      barrelBlast: (x, z) => this._barrelBlast(x, z),
      noteHit: () => game.score.noteHit(),
      hurtPlayer: (n, x, z, opts) => game.hurtPlayer(n, x, z, opts),
      knockPlayer: (dx, dz, impulse) => game.player.knock(dx, dz, impulse),
      trauma: (n) => game.camera.addTrauma(n),
      sfx: (name) => game.sfx(name),
      queueBarrel: (obstacle, t) => this.pending.push({ t, obstacle })
    };
  }

  // ---------- 玩家武器 ----------

  fireCannon(player) {
    const g = this.game;
    const yaw = player.turretYaw;
    const pitch = player.gunPitch || 0;
    const cp = Math.cos(pitch);
    const dx = Math.sin(yaw) * cp;
    const dy = Math.sin(pitch);
    const dz = Math.cos(yaw) * cp;
    const m = player.muzzleWorld(_v);
    // 首帧扫掠从车体中心出发，避免贴身的敌人被炮口越过
    this.shells.push({
      x: m.x, y: m.y, z: m.z, dx, dy, dz,
      px: player.pos.x, py: m.y, pz: player.pos.z, first: true,
      life: CFG.cannon.life, scored: false
    });
    g.score.noteShot();
    player.addRecoil();
    g.vfx.muzzleFlash(m, { x: dx, y: dy, z: dz }, 1);
    g.camera.addTrauma(0.18);
    g.sfx("cannon");
    // 抛壳：每 3 发补一层弹壳落地声，避免 1.4s 一发的节奏太密
    this.cannonShots = (this.cannonShots || 0) + 1;
    if (this.cannonShots % 3 === 0) g.sfx("casing");
  }

  // 机枪公共射线：从 origin 沿 (dx,dy,dz) 打一条即时弹道，返回命中点。
  _mgRay(ox, oy, oz, dx, dy, dz, range, damage, flash) {
    const g = this.game;
    const ex = ox + dx * range;
    const ey = oy + dy * range;
    const ez = oz + dz * range;

    let tBest = 2;
    let kind = null;
    let target = null;
    const enemies = g.enemies ? g.enemies.list : [];
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      const t = segmentCircleT(ox, oz, ex, ez, e.x, e.z, e.r);
      if (t < 0 || t >= tBest) continue;
      const hy = oy + (ey - oy) * t;
      if (hy < e.y0 - 0.3 || hy > e.y1 + 0.3) continue;
      tBest = t;
      kind = "enemy";
      target = e;
    }
    const yAt = (t) => oy + (ey - oy) * t;
    const wh = g.world.raycast(ox, oz, ex, ez, 0, false, yAt);
    if (wh && wh.t < tBest) {
      tBest = wh.t;
      kind = wh.obstacle.kind;
      target = wh.obstacle;
    }
    const tHit = kind ? tBest : 1;
    const hx = ox + (ex - ox) * tHit;
    const hy = oy + (ey - oy) * tHit;
    const hz = oz + (ez - oz) * tHit;
    const at = { x: hx, y: hy, z: hz };

    if (kind === "enemy") {
      g.vfx.hitSpark(at);
      g.enemies.damage(target, damage, { x: hx, z: hz, source: "mg" });
    } else if (kind === "cactus" || kind === "crate") {
      g.world.damageProp(target);
      g.vfx.burst({ x: target.x, y: 0.4, z: target.z }, 0.55);
      g.sfx("break");
    } else if (kind) {
      g.vfx.hitSpark(at);
    }
    g.vfx.tracer({ x: ox, y: oy, z: oz }, at);
    g.vfx.muzzleFlash({ x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz }, flash);
    return at;
  }

  // 兼容入口：原来只有一挺同轴枪
  fireMg(player) {
    this.fireCoax(player);
  }

  // 同轴 MG34：跟着炮塔与炮管俯仰
  fireCoax(player) {
    const g = this.game;
    const st = player.stats;
    const yaw = player.turretYaw;
    const pitch = player.gunPitch || 0;
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const a = yaw + (Math.random() * 2 - 1) * CFG.mg.spread;
    const dx = Math.sin(a) * cp;
    const dy = sp + (Math.random() * 2 - 1) * CFG.mg.spread;
    const dz = Math.cos(a) * cp;
    const m = player.muzzleWorld(_v);
    // 机枪在炮管右侧、靠后一点
    const ox = m.x - dx * 1.6 - Math.cos(yaw) * 0.3;
    const oy = m.y;
    const oz = m.z - dz * 1.6 + Math.sin(yaw) * 0.3;
    this._mgRay(ox, oy, oz, dx, dy, dz, CFG.mg.range, st.mgDamage, 0.4);
    g.vfx.casing({ x: ox, y: oy + 0.1, z: oz });
    g.camera.addTrauma(0.02);
    g.sfx("mg");
  }

  // 炮塔顶部防空 MG34：跟枪架的世界角与独立俯仰，能抬头打无人机
  fireAa(player) {
    const st = player.stats;
    const yaw = player.mgWorldYaw;
    const pitch = player.mgPitch;
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const a = yaw + (Math.random() * 2 - 1) * CFG.aa.spread;
    const dx = Math.sin(a) * cp;
    const dy = sp + (Math.random() * 2 - 1) * CFG.aa.spread;
    const dz = Math.cos(a) * cp;
    const m = player.mountWorld(_v);
    this._mgRay(m.x, m.y, m.z, dx, dy, dz, CFG.aa.range, st.mgDamage, 0.3);
    const g = this.game;
    g.vfx.casing({ x: m.x, y: m.y, z: m.z });
    g.camera.addTrauma(0.02);
    g.sfx("mg");
  }

  // ---------- 敌方弹道 ----------

  // 直线子弹；blast > 0 时为落地/命中爆炸的炮弹
  fireBullet(from, to, speed, damage, blast = 0, kind = "mg", pen = 10, source = "enemy") {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    this.bullets.push({
      x: from.x, y: from.y, z: from.z,
      vx: (dx / len) * speed, vy: (dy / len) * speed, vz: (dz / len) * speed,
      damage, blast, life: 3.2, kind, pen, source,
      size: blast ? 0.34 : 0.17,
      len: blast ? 1.5 : 1.1
    });
  }

  // 迫击炮弹：抛物线越过障碍，落点有预警圈
  fireMortar(from, tx, tz, flight, blastRadius, damage) {
    if (this.mortars.length >= 24) return;
    this.mortars.push({ x0: from.x, y0: from.y, z0: from.z, tx, tz, t: 0, flight, r: blastRadius, damage });
  }

  // ---------- 更新 ----------

  update(dt) {
    const ctx = this._ctx;
    const vfx = this.vfx;

    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      const r = stepShell(s, dt, ctx);
      if (r.impact) {
        this.shells.splice(i, 1);
        shellImpact(s, r.x, r.y, r.z, r.kind, r.target, ctx);
        continue;
      }
      vfx.trail(r.x, s.y, r.z, PALETTE.fx.fire, 0.24, 0.1);
    }

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      if (stepBullet(this.bullets[i], dt, ctx)) this.bullets.splice(i, 1);
    }

    for (let i = this.mortars.length - 1; i >= 0; i--) {
      if (stepMortar(this.mortars[i], dt, ctx)) this.mortars.splice(i, 1);
    }

    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      p.t -= dt;
      if (p.t > 0) continue;
      this.pending.splice(i, 1);
      const o = p.obstacle;
      if (o.alive && this.world.damageProp(o)) this._barrelBlast(o.x, o.z);
    }

    this.view.renderShells(this.shells);
    this.view.renderBullets(this.bullets);
    this.view.renderMortars(this.mortars);
  }

  // 油桶爆炸：对敌人 80、半径 6，对玩家 25；返回是否波及敌人
  _barrelBlast(x, z) {
    return barrelBlast(x, z, this._ctx);
  }

  clear() {
    this.shells.length = 0;
    this.bullets.length = 0;
    this.mortars.length = 0;
    this.pending.length = 0;
    this.view.renderShells(this.shells);
    this.view.renderBullets(this.bullets);
    this.view.renderMortars(this.mortars);
  }
}
