// 玩家坦克：车体驾驶、炮塔瞄准、武器计时、护盾与受伤。
import * as THREE from "three";
import { CFG } from "../config.js";
import { clamp, damp, rotateToward, wrapAngle } from "../core/math.js";
import { makePlayerStats } from "./upgrades.js";
import { buildTank } from "../render/models.js";

const P = CFG.player;
const GUN_Z = 0.9;

export class Player {
  constructor(game) {
    this.game = game;
    this.model = buildTank();
    this.pos = { x: 0, z: 0 };
    this.aim = { x: 0, z: 12 };
    this._v = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.stats = makePlayerStats();
    this.levels = {};
    this.hp = this.stats.maxHp;
    this.alive = true;
    this.pos.x = 0;
    this.pos.z = 0;
    this.heading = 0;
    this.turretYaw = 0;
    this.speed = 0;
    this.reload = 0;
    this.mgTimer = 0;
    this.recoil = 0;
    this.kick = 0;
    this.pitch = 0;
    this.roll = 0;
    this.dist = 0;
    this.shieldReady = false;
    this.shieldTimer = 0;
    this.absorbed = false;
    this.hurtFlash = 0;
    this.dustTimer = 0;
    this.kx = 0;
    this.kz = 0;
    this.sync();
  }

  get radius() {
    return P.radius;
  }

  // 护盾充能进度 0..1；没有护盾时为 0
  get shieldProgress() {
    const st = this.stats;
    if (st.shieldLevel <= 0) return 0;
    if (this.shieldReady) return 1;
    return st.shieldCooldown > 0 ? 1 - Math.max(0, this.shieldTimer) / st.shieldCooldown : 0;
  }

  // 升级生效后同步：首次获得护盾时立即可用，升级充能时间时保留当前进度
  syncUpgrades(prevShieldLevel) {
    if (this.stats.shieldLevel > 0 && prevShieldLevel === 0) {
      this.shieldReady = true;
      this.shieldTimer = 0;
    }
  }

  // 标题界面：不接受输入，炮塔缓慢巡视
  idle(dt) {
    this.speed = damp(this.speed, 0, 6, dt);
    this.recoil = damp(this.recoil, 0, 9, dt);
    this.kick = damp(this.kick, 0, 7, dt);
    this.pitch = damp(this.pitch, 0, 8, dt);
    this.roll = damp(this.roll, 0, 6, dt);
    this.turretYaw = wrapAngle(this.turretYaw + dt * 0.35);
    this.sync();
  }

  // 炮口的世界坐标
  muzzleWorld(out) {
    this.model.root.updateMatrixWorld(true);
    return this.model.muzzle.getWorldPosition(out);
  }

  aimAt(point) {
    this.aim.x = point.x;
    this.aim.z = point.z;
  }

  update(dt, input, world) {
    const st = this.stats;
    const prevSpeed = this.speed;

    // ---- 车体 ----
    const dead = !this.alive;
    const thr = dead ? 0 : (input.down("KeyW") ? 1 : 0) - (input.down("KeyS") ? 1 : 0);
    const steer = dead ? 0 : (input.down("KeyA") ? 1 : 0) - (input.down("KeyD") ? 1 : 0);
    const maxF = P.maxSpeed * st.speedMul;
    const target = thr > 0 ? maxF : thr < 0 ? -P.maxReverse * st.speedMul : 0;
    const sameDir = this.speed === 0 || Math.sign(target) === Math.sign(this.speed);
    const rate = thr !== 0 && sameDir ? P.accel : thr === 0 ? P.accel : P.brake;
    if (this.speed < target) this.speed = Math.min(target, this.speed + rate * dt);
    else if (this.speed > target) this.speed = Math.max(target, this.speed - rate * dt);

    const high = Math.abs(this.speed) > maxF * 0.6;
    const turn = P.turnRate * st.turnMul * (high ? P.turnHighSpeed : 1);
    this.heading = wrapAngle(this.heading + steer * turn * dt * (this.speed < -0.1 ? -1 : 1));

    const px = this.pos.x;
    const pz = this.pos.z;
    const step = this.speed * dt;
    this.pos.x += Math.sin(this.heading) * step + this.kx * dt;
    this.pos.z += Math.cos(this.heading) * step + this.kz * dt;
    const kd = Math.exp(-6 * dt);
    this.kx *= kd;
    this.kz *= kd;
    world.resolve(this.pos, P.radius);
    const moved = Math.hypot(this.pos.x - px, this.pos.z - pz);
    if (Math.abs(step) > 1e-5 && moved < Math.abs(step) * 0.35) this.speed *= Math.exp(-10 * dt);
    this.dist += Math.sign(this.speed) * moved;

    // ---- 炮塔 ----
    const cam = this.game.camera;
    if (!dead && cam.screenToPlane(input.aim.ndcX, input.aim.ndcY, P.aimPlaneY, this.aim)) {
      const dx = this.aim.x - this.pos.x;
      const dz = this.aim.z - this.pos.z;
      if (dx * dx + dz * dz > 1) {
        this.turretYaw = rotateToward(this.turretYaw, Math.atan2(dx, dz), P.turretRate * st.traverseMul * dt);
      }
    }

    // ---- 武器计时 ----
    if (this.reload > 0) this.reload -= dt;
    if (this.mgTimer > 0) this.mgTimer -= dt;
    const proj = this.game.projectiles;
    if (this.alive && proj) {
      // 按下事件即使在同一帧内已抬起也算一次开火，快速点击不会漏
      if ((input.mouse.left || input.clicked.left) && this.reload <= 0) {
        this.reload = st.reload;
        proj.fireCannon(this);
      }
      if ((input.mouse.right || input.clicked.right || input.down("Space")) && this.mgTimer <= 0) {
        this.mgTimer = 1 / st.mgRate;
        proj.fireMg(this);
      }
    }

    // ---- 护盾充能 ----
    if (st.shieldLevel > 0 && !this.shieldReady) {
      this.shieldTimer -= dt;
      if (this.shieldTimer <= 0) this.shieldReady = true;
    }
    if (this.hurtFlash > 0) this.hurtFlash -= dt;

    // ---- 车身动态 ----
    const accel = dt > 0 ? (this.speed - prevSpeed) / dt : 0;
    this.recoil = damp(this.recoil, 0, 9, dt);
    this.kick = damp(this.kick, 0, 7, dt);
    this.pitch = damp(this.pitch, clamp(-accel * 0.004, -0.06, 0.06) - this.kick * 0.05, 8, dt);
    this.roll = damp(this.roll, steer * (this.speed / maxF) * 0.05, 6, dt);
    this.sync();

    // ---- 履带印与扬尘 ----
    const vfx = this.game.vfx;
    if (vfx && Math.abs(this.speed) > 1.5) {
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = 0.09;
        vfx.trackMark(this.pos, this.heading);
        vfx.dust(this.pos, this.heading, this.speed);
      }
    }
  }

  sync() {
    const m = this.model;
    m.root.position.set(this.pos.x, 0, this.pos.z);
    m.root.rotation.y = this.heading;
    m.turret.rotation.y = this.turretYaw - this.heading;
    m.gun.position.z = GUN_Z - this.recoil * 0.4;
    m.hull.rotation.x = this.pitch;
    m.hull.rotation.z = this.roll;
    m.hull.position.y = Math.sin(this.dist * 3.2) * 0.012 * Math.min(1, Math.abs(this.speed) / 3);
    m.setDrive(this.dist);
  }

  // 被击退：沿 (dx, dz) 方向获得速度 v
  knock(dx, dz, v) {
    this.kx += dx * v;
    this.kz += dz * v;
  }

  // 开火后坐：炮管后缩 0.4、车体晃动
  addRecoil() {
    this.recoil = 1;
    this.kick = 1;
  }

  // 返回实际扣除的装甲；护盾抵挡时返回 0 并把 absorbed 置为 true
  takeDamage(n) {
    this.absorbed = false;
    if (!this.alive) return 0;
    if (this.stats.shieldLevel > 0 && this.shieldReady) {
      this.shieldReady = false;
      this.shieldTimer = this.stats.shieldCooldown;
      this.absorbed = true;
      return 0;
    }
    this.hp = Math.max(0, this.hp - n);
    this.hurtFlash = 0.25;
    if (this.hp <= 0) this.alive = false;
    return n;
  }

  heal(n) {
    const before = this.hp;
    this.hp = Math.min(this.stats.maxHp, this.hp + n);
    return this.hp - before;
  }
}
