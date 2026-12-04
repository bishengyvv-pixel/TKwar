// 弹道：玩家主炮与机枪、敌方子弹、迫击炮弹与预警圈。
import * as THREE from "three";
import { CFG } from "../config.js";
import { segmentCircleT } from "../core/math.js";
import { splashDamage } from "../sim/combat/damage.js";
import { PALETTE, buildColored, toonMeshOf, toonVertexMat, glowMat, P, cyl, sph } from "../render/toon.js";
import { SpinPool } from "../render/models.js";

const HP = Math.PI / 2;
const MAX_SHELL = 16;
const MAX_BULLET = 96;
const MAX_BOSS_SHELL = 24;
const MAX_MORTAR = 24;

const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _z = new THREE.Vector3(0, 0, 1);
const _d = new THREE.Vector3();

export class Projectiles {
  constructor(game) {
    this.game = game;
    this.shells = [];
    this.bullets = [];
    this.mortars = [];
    this.pending = [];
    const scene = game.scene;

    // 玩家炮弹：黄色弹体 + 红色弹头
    const shellGeo = toonMeshOf(buildColored([
      P(cyl(0.16, 0.16, 0.7, 8), 0xffd23f, 0, 0, 0, HP),
      P(cyl(0, 0.16, 0.34, 8), 0xff4d3d, 0, 0, 0.52, HP)
    ], 0)).geometry;
    this.shellPool = new SpinPool(shellGeo, toonVertexMat(), MAX_SHELL, 0.04).addTo(scene);
    this.shellPool.main.castShadow = true;

    // 敌方子弹与 Boss 炮弹：沿飞行方向拉长的亮条
    const streak = new THREE.BoxGeometry(1, 1, 1);
    this.bulletPool = new SpinPool(streak, glowMat(PALETTE.fx.enemyTracer), MAX_BULLET).addTo(scene);
    this.bossPool = new SpinPool(streak, glowMat(0xff9f1c), MAX_BOSS_SHELL).addTo(scene);

    const mortarGeo = toonMeshOf(buildColored([
      P(sph(0.34, 8, 6), 0x33194f),
      P(cyl(0.13, 0.13, 0.3, 6), 0xff5a3c, 0, 0.3, 0)
    ], 0)).geometry;
    this.mortarPool = new SpinPool(mortarGeo, toonVertexMat(), MAX_MORTAR, 0.04).addTo(scene);
    this.mortarPool.main.castShadow = true;

    // 迫击炮预警圈：外圈固定，内盘随落地时间铺满
    const ring = new THREE.RingGeometry(0.88, 1, 36);
    ring.rotateX(-HP);
    this.warnRing = new SpinPool(ring, glowMat(PALETTE.fx.warn), MAX_MORTAR).addTo(scene);
    const disc = new THREE.CircleGeometry(1, 36);
    disc.rotateX(-HP);
    this.warnFill = new SpinPool(disc, new THREE.MeshBasicMaterial({
      color: PALETTE.fx.warn, transparent: true, opacity: 0.3, depthWrite: false
    }), MAX_MORTAR).addTo(scene);
    this.warnFill.main.renderOrder = 2;
  }

  // ---------- 玩家武器 ----------

  fireCannon(player) {
    const g = this.game;
    const yaw = player.turretYaw;
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    const m = player.muzzleWorld(_v);
    // 首帧扫掠从车体中心出发，避免贴身的敌人被炮口越过
    this.shells.push({
      x: m.x, y: m.y, z: m.z, dx, dz,
      px: player.pos.x, pz: player.pos.z, first: true,
      life: CFG.cannon.life, scored: false
    });
    g.score.noteShot();
    player.addRecoil();
    g.vfx.muzzleFlash(m, { x: dx, y: 0, z: dz }, 1);
    g.camera.addTrauma(0.18);
    g.sfx("cannon");
  }

  fireMg(player) {
    const g = this.game;
    const st = player.stats;
    const yaw = player.turretYaw;
    const a = yaw + (Math.random() * 2 - 1) * CFG.mg.spread;
    const dx = Math.sin(a);
    const dz = Math.cos(a);
    const m = player.muzzleWorld(_v);
    // 机枪在炮管右侧、靠后一点
    const ox = m.x - dx * 1.6 - Math.cos(yaw) * 0.3;
    const oz = m.z - dz * 1.6 + Math.sin(yaw) * 0.3;
    const ex = ox + dx * CFG.mg.range;
    const ez = oz + dz * CFG.mg.range;

    let tBest = 2;
    let kind = null;
    let target = null;
    const enemies = g.enemies ? g.enemies.list : [];
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      const t = segmentCircleT(ox, oz, ex, ez, e.x, e.z, e.r);
      if (t >= 0 && t < tBest) {
        tBest = t;
        kind = "enemy";
        target = e;
      }
    }
    const wh = g.world.raycast(ox, oz, ex, ez, 0);
    if (wh && wh.t < tBest) {
      tBest = wh.t;
      kind = wh.obstacle.kind;
      target = wh.obstacle;
    }
    const hx = ox + (ex - ox) * (kind ? tBest : 1);
    const hz = oz + (ez - oz) * (kind ? tBest : 1);
    const at = { x: hx, y: m.y, z: hz };

    if (kind === "enemy") {
      g.vfx.hitSpark(at);
      g.enemies.damage(target, st.mgDamage, { x: hx, z: hz, source: "mg" });
    } else if (kind === "cactus" || kind === "crate") {
      g.world.damageProp(target);
      g.vfx.burst({ x: target.x, y: 0.4, z: target.z }, 0.55);
      g.sfx("break");
    } else if (kind) {
      g.vfx.hitSpark(at);
    }
    g.vfx.tracer({ x: ox, y: m.y, z: oz }, at);
    g.vfx.muzzleFlash({ x: ox, y: m.y, z: oz }, { x: dx, y: 0, z: dz }, 0.4);
    g.vfx.casing({ x: ox, y: m.y + 0.1, z: oz });
    g.camera.addTrauma(0.03);
    g.sfx("mg");
  }

  // ---------- 敌方弹道 ----------

  // 直线子弹；blast > 0 时为落地/命中爆炸的炮弹
  fireBullet(from, to, speed, damage, blast = 0) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    this.bullets.push({
      x: from.x, y: from.y, z: from.z,
      vx: (dx / len) * speed, vy: (dy / len) * speed, vz: (dz / len) * speed,
      damage, blast, life: 3.2,
      size: blast ? 0.34 : 0.17,
      len: blast ? 1.5 : 1.1
    });
  }

  // 迫击炮弹：抛物线越过障碍，落点有预警圈
  fireMortar(from, tx, tz, flight, blastRadius, damage) {
    if (this.mortars.length >= MAX_MORTAR) return;
    this.mortars.push({ x0: from.x, y0: from.y, z0: from.z, tx, tz, t: 0, flight, r: blastRadius, damage });
  }

  // ---------- 更新 ----------

  update(dt) {
    this._updateShells(dt);
    this._updateBullets(dt);
    this._updateMortars(dt);
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      p.t -= dt;
      if (p.t > 0) continue;
      this.pending.splice(i, 1);
      const o = p.obstacle;
      if (o.alive && this.game.world.damageProp(o)) this._barrelBlast(o.x, o.z);
    }
    this._render();
  }

  _updateShells(dt) {
    const g = this.game;
    const C = CFG.cannon;
    const enemies = g.enemies ? g.enemies.list : [];
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.life -= dt;
      const ax = s.first ? s.px : s.x;
      const az = s.first ? s.pz : s.z;
      const step = C.speed * dt;
      const bx = s.x + s.dx * step;
      const bz = s.z + s.dz * step;

      let tBest = 2;
      let kind = null;
      let target = null;
      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (!e.alive) continue;
        const t = segmentCircleT(ax, az, bx, bz, e.x, e.z, e.r + C.radius);
        if (t >= 0 && t < tBest) {
          tBest = t;
          kind = "enemy";
          target = e;
        }
      }
      const wh = g.world.raycast(ax, az, bx, bz, C.radius);
      if (wh && wh.t < tBest) {
        tBest = wh.t;
        kind = wh.obstacle.kind;
        target = wh.obstacle;
      }

      const out = Math.hypot(bx, bz) > CFG.arena.radius + 3;
      if (kind || s.life <= 0 || out) {
        const t = kind ? tBest : 1;
        this.shells.splice(i, 1);
        this._shellImpact(s, ax + (bx - ax) * t, az + (bz - az) * t, kind, target);
        continue;
      }
      s.first = false;
      s.x = bx;
      s.z = bz;
      g.vfx.trail(bx, s.y, bz, PALETTE.fx.fire, 0.24, 0.1);
    }
  }

  _shellImpact(s, ix, iz, kind, target) {
    const g = this.game;
    const st = g.player.stats;
    const enemies = g.enemies ? g.enemies.list : [];
    let hit = false;

    if (kind === "enemy") {
      g.enemies.damage(target, st.directDamage, { x: ix, z: iz, direct: true, source: "cannon" });
      hit = true;
    } else if (kind === "barrel") {
      g.world.damageProp(target);
      if (this._barrelBlast(target.x, target.z)) hit = true;
    } else if (kind === "cactus" || kind === "crate") {
      g.world.damageProp(target);
      g.sfx("break");
    }

    // 爆炸波及与击退：直接命中者只吃直接伤害，爆炸伤害只给波及的其他敌人
    for (let j = 0; j < enemies.length; j++) {
      const e = enemies[j];
      if (!e.alive) continue;
      const dx = e.x - ix;
      const dz = e.z - iz;
      const d = Math.hypot(dx, dz);
      if (e !== target) {
        const edge = Math.max(0, d - e.r);
        const dmg = splashDamage(st.splashDamage, edge, st.splashRadius);
        if (dmg > 0) {
          g.enemies.damage(e, dmg, { x: ix, z: iz, source: "cannon" });
          hit = true;
        }
      }
      if (d < st.splashRadius && d > 1e-3 && e.alive) {
        g.enemies.knockback(e, dx / d, dz / d, 6 * (1 - 0.7 * (d / st.splashRadius)));
      }
    }
    if (hit && !s.scored) g.score.noteHit();

    g.vfx.burst({ x: ix, y: 0, z: iz }, 1);
    const pd = Math.hypot(ix - g.player.pos.x, iz - g.player.pos.z);
    g.camera.addTrauma(Math.max(0, 0.45 - pd * 0.012));
    g.sfx("explode");
  }

  // 油桶爆炸：对敌人 80、半径 6，对玩家 25；返回是否波及敌人
  _barrelBlast(x, z) {
    const g = this.game;
    const A = CFG.arena;
    const enemies = g.enemies ? g.enemies.list : [];
    let hit = false;
    for (let j = 0; j < enemies.length; j++) {
      const e = enemies[j];
      if (!e.alive) continue;
      const dx = e.x - x;
      const dz = e.z - z;
      const d = Math.hypot(dx, dz);
      const dmg = splashDamage(A.barrelDamage, Math.max(0, d - e.r), A.barrelBlastRadius);
      if (dmg > 0) {
        g.enemies.damage(e, dmg, { x, z, source: "barrel" });
        hit = true;
      }
      if (d < A.barrelBlastRadius && d > 1e-3 && e.alive) g.enemies.knockback(e, dx / d, dz / d, 8);
    }
    const p = g.player;
    const pd = Math.hypot(p.pos.x - x, p.pos.z - z);
    if (pd < A.barrelBlastRadius) {
      g.hurtPlayer(splashDamage(A.barrelPlayerDamage, pd, A.barrelBlastRadius), x, z);
      if (pd > 1e-3) p.knock((p.pos.x - x) / pd, (p.pos.z - z) / pd, 5);
    }
    // 连锁引爆附近的油桶
    for (const o of g.world.alive) {
      if (o.kind === "barrel" && Math.hypot(o.x - x, o.z - z) < 4) this.pending.push({ t: 0.16, obstacle: o });
    }
    g.vfx.burst({ x, y: 0.5, z }, 1.6);
    g.camera.addTrauma(Math.max(0.1, 0.6 - pd * 0.012));
    g.sfx("explodeBig");
    return hit;
  }

  _updateBullets(dt) {
    const g = this.game;
    const p = g.player;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      const nx = b.x + b.vx * dt;
      const ny = b.y + b.vy * dt;
      const nz = b.z + b.vz * dt;
      let done = b.life <= 0;
      let at = null;
      let hitPlayer = false;

      // 岩石阻挡
      const wh = g.world.raycast(b.x, b.z, nx, nz, 0, true);
      if (wh) {
        at = { x: b.x + (nx - b.x) * wh.t, y: b.y + (ny - b.y) * wh.t, z: b.z + (nz - b.z) * wh.t };
        done = true;
      } else if (p.alive) {
        // 水平距离小于玩家半径且高度低于 2.5
        const t = segmentCircleT(b.x, b.z, nx, nz, p.pos.x, p.pos.z, p.radius);
        if (t >= 0 && b.y + (ny - b.y) * t < 2.5) {
          at = { x: b.x + (nx - b.x) * t, y: b.y + (ny - b.y) * t, z: b.z + (nz - b.z) * t };
          done = true;
          hitPlayer = true;
        }
      }
      if (!done && ny <= 0.05) {
        at = { x: nx, y: 0.05, z: nz };
        done = true;
      }
      if (done) {
        this.bullets.splice(i, 1);
        if (at) {
          if (b.blast > 0) {
            const d = Math.hypot(p.pos.x - at.x, p.pos.z - at.z);
            if (p.alive && d < b.blast) g.hurtPlayer(splashDamage(b.damage, d, b.blast), at.x, at.z);
            g.vfx.burst({ x: at.x, y: 0, z: at.z }, 0.9);
            g.sfx("explode");
          } else {
            // 普通子弹：命中玩家造成伤害，打在岩石或地面上只溅火花
            if (hitPlayer) g.hurtPlayer(b.damage, at.x, at.z);
            g.vfx.hitSpark(at, PALETTE.fx.enemyTracer);
          }
        }
        continue;
      }
      b.x = nx;
      b.y = ny;
      b.z = nz;
    }
  }

  _updateMortars(dt) {
    const g = this.game;
    const p = g.player;
    for (let i = this.mortars.length - 1; i >= 0; i--) {
      const m = this.mortars[i];
      m.t += dt;
      if (m.t < m.flight) continue;
      this.mortars.splice(i, 1);
      const d = Math.hypot(p.pos.x - m.tx, p.pos.z - m.tz);
      if (p.alive && d < m.r) g.hurtPlayer(splashDamage(m.damage, d, m.r), m.tx, m.tz);
      g.vfx.burst({ x: m.tx, y: 0, z: m.tz }, 1.1);
      g.camera.addTrauma(Math.max(0, 0.35 - d * 0.012));
      g.sfx("explode");
    }
  }

  _render() {
    this.shellPool.begin();
    for (let i = 0; i < this.shells.length; i++) {
      const s = this.shells[i];
      _e.set(0, Math.atan2(s.dx, s.dz), 0);
      _q.setFromEuler(_e);
      _p.set(s.x, s.y, s.z);
      _s.set(1, 1, 1);
      this.shellPool.push(_m.compose(_p, _q, _s));
    }
    this.shellPool.end();

    this.bulletPool.begin();
    this.bossPool.begin();
    for (let i = 0; i < this.bullets.length; i++) {
      const b = this.bullets[i];
      _d.set(b.vx, b.vy, b.vz).normalize();
      _q.setFromUnitVectors(_z, _d);
      _p.set(b.x, b.y, b.z);
      _s.set(b.size, b.size, b.len);
      (b.blast > 0 ? this.bossPool : this.bulletPool).push(_m.compose(_p, _q, _s));
    }
    this.bulletPool.end();
    this.bossPool.end();

    this.mortarPool.begin();
    this.warnRing.begin();
    this.warnFill.begin();
    for (let i = 0; i < this.mortars.length; i++) {
      const m = this.mortars[i];
      const u = m.t / m.flight;
      const y = m.y0 * (1 - u) + 4 * 10 * u * (1 - u);
      _q.identity();
      _p.set(m.x0 + (m.tx - m.x0) * u, y, m.z0 + (m.tz - m.z0) * u);
      _s.set(1, 1, 1);
      this.mortarPool.push(_m.compose(_p, _q, _s));
      _p.set(m.tx, 0.09, m.tz);
      _s.set(m.r, 1, m.r);
      this.warnRing.push(_m.compose(_p, _q, _s));
      const f = Math.max(0.02, u);
      _s.set(m.r * f, 1, m.r * f);
      this.warnFill.push(_m.compose(_p, _q, _s));
    }
    this.mortarPool.end();
    this.warnRing.end();
    this.warnFill.end();
  }

  clear() {
    this.shells.length = 0;
    this.bullets.length = 0;
    this.mortars.length = 0;
    this.pending.length = 0;
    this._render();
  }
}
