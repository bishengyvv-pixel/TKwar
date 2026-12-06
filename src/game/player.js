// 玩家坦克：把车体运动（Drive）、生存状态（Combat）、武器计时（Weapons）
// 与模型表现（player/view）组合起来，只负责每帧的调用顺序。
import * as THREE from "three";
import { CFG } from "../config.js";
import { makePlayerStats } from "./upgrades.js";
import { buildTank } from "../render/models/index.js";
import { Drive } from "../sim/player/drive.js";
import { Combat } from "../sim/player/combat.js";
import { Weapons } from "../sim/player/weapons.js";
import { readControls } from "./player/controller.js";
import { createPose, resetPose, settlePose, updatePose, syncModel } from "./player/view.js";

const P = CFG.player;

export class Player {
  constructor(game) {
    this.camera = game.camera;
    this.projectiles = null;
    this.vfx = null;
    this.model = buildTank();
    this.drive = new Drive();
    this.combat = new Combat(makePlayerStats);
    this.weapons = new Weapons();
    this.pose = createPose();
    this._v = new THREE.Vector3();
    this.dustTimer = 0;
    // 开火动作只建一次，避免每帧分配闭包
    this._actions = {
      cannon: () => this.projectiles.fireCannon(this),
      // 数字键 2 / 3 切换：同轴机枪跟着炮塔，防空机枪跟着枪架
      coax: () => this.projectiles.fireCoax(this),
      aa: () => this.projectiles.fireAa(this),
      // 兼容旧调用：两挺一起打
      mg: () => {
        this.projectiles.fireCoax(this);
        this.projectiles.fireAa(this);
      }
    };
    this.reset();
  }

  // ---- 对外状态：其余模块直接读这些字段 ----
  get pos() { return this.drive.pos; }
  get aim() { return this.drive.aim; }
  get heading() { return this.drive.heading; }
  get speed() { return this.drive.speed; }
  get turretYaw() { return this.drive.turretYaw; }
  get gunPitch() { return this.drive.gunPitch; }
  get mgYaw() { return this.drive.mgYaw; }
  get mgWorldYaw() { return this.drive.mgWorldYaw; }
  get mgPitch() { return this.drive.mgPitch; }
  get dist() { return this.drive.dist; }
  get radius() { return P.radius; }
  get stats() { return this.combat.stats; }
  get levels() { return this.combat.levels; }
  get hp() { return this.combat.hp; }
  set hp(v) { this.combat.hp = v; }
  get alive() { return this.combat.alive; }
  set alive(v) { this.combat.alive = v; }
  get reload() { return this.weapons.reload; }
  get mgAmmo() { return this.weapons.mgAmmo; }
  get mgAmmoMax() { return this.weapons.mgAmmoMax; }
  get mgMode() { return this.weapons.mgMode; }
  setMgMode(mode) { return this.weapons.setMgMode(mode); }
  get mgReloading() { return this.weapons.mgReloading; }
  get mgReloadProgress() { return this.weapons.mgReloadProgress; }
  get mgReload() { return this.weapons.mgReload; }
  get shieldReady() { return this.combat.shieldReady; }
  set shieldReady(v) { this.combat.shieldReady = v; }
  get shieldTimer() { return this.combat.shieldTimer; }
  set shieldTimer(v) { this.combat.shieldTimer = v; }
  get shieldProgress() { return this.combat.shieldProgress; }
  get absorbed() { return this.combat.absorbed; }
  get modules() { return this.combat.modules; }
  get broken() { return this.combat.broken; }
  get lastHit() { return this.combat.lastHit; }

  reset() {
    this.combat.reset();
    this.drive.reset();
    this.weapons.reset();
    resetPose(this.pose);
    this.dustTimer = 0;
    this.sync();
  }

  // 升级生效后同步：首次获得护盾时立即可用
  syncUpgrades(prevShieldLevel) {
    this.combat.syncUpgrades(prevShieldLevel);
  }

  // 标题界面：不接受输入，炮塔缓慢巡视
  idle(dt) {
    this.drive.coast(dt);
    settlePose(this.pose, dt);
    this.sync();
  }

  // 炮口的世界坐标
  muzzleWorld(out) {
    this.model.root.updateMatrixWorld(true);
    return this.model.muzzle.getWorldPosition(out);
  }

  // 防空枪架枪口的世界坐标
  mountWorld(out) {
    this.model.root.updateMatrixWorld(true);
    return this.model.mgMuzzle.getWorldPosition(out);
  }

  aimAt(point) {
    this.drive.aim.x = point.x;
    this.drive.aim.y = point.y === undefined ? P.aimPlaneY : point.y;
    this.drive.aim.z = point.z;
  }

  update(dt, input, world) {
    const d = this.drive;
    const c = this.combat;
    const w = this.weapons;
    const prevSpeed = d.speed;

    // ---- 车体 ----
    const controls = readControls(input, c.alive);
    this.controls = controls;
    const maxF = d.step(dt, controls, c.stats, world);

    // ---- 炮塔 ----
    if (c.alive) {
      d.aimTurret(dt, this.camera, input.aim.ndcX, input.aim.ndcY, c.stats);
      // 防空枪架独立跟踪，不受炮塔转速限制
      d.aimMount(dt, this.camera, input.aim.ndcX, input.aim.ndcY);
    }

    // ---- 武器 ----
    w.tick(dt);
    if (c.alive && this.projectiles) w.fire(c.stats, input, this._actions);

    // ---- 护盾充能与受伤闪白 ----
    c.update(dt);

    // ---- 车身动态 ----
    const accel = dt > 0 ? (d.speed - prevSpeed) / dt : 0;
    updatePose(this.pose, dt, accel, controls.steer, d.speed, maxF);
    this.sync();

    // ---- 履带印与扬尘 ----
    const vfx = this.vfx;
    if (vfx && Math.abs(d.speed) > 1.5) {
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = 0.09;
        vfx.trackMark(d.pos, d.heading);
        vfx.dust(d.pos, d.heading, d.speed);
      }
    }
  }

  sync() {
    syncModel(this.model, this.drive, this.pose);
  }

  // 被击退：沿 (dx, dz) 方向获得速度 v
  knock(dx, dz, v) {
    this.drive.knock(dx, dz, v);
  }

  // 开火后坐：炮管后缩 0.4、车体晃动
  addRecoil() {
    this.pose.recoil = 1;
    this.pose.kick = 1;
  }

  // 命中结算：event 见 sim/player/modules.js；返回结算摘要
  takeDamage(event) {
    return this.combat.hit(event);
  }

  heal(n) {
    return this.combat.heal(n);
  }
}
