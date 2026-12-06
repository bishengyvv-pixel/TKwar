// 玩家的生存状态：结构值（原 hp）、模块、存活、护盾充能与受伤闪白。
// 纯逻辑（只依赖注入的属性工厂），不引用 Three.js。
import { createModuleState, resolveHit, moduleEffects, brokenList } from "./modules.js";

export class Combat {
  // makeStats：升级系统提供的属性工厂（每次重置都重新算一份）
  constructor(makeStats) {
    this.makeStats = makeStats;
    this.reset();
  }

  reset() {
    this.stats = this.makeStats();
    this.modules = createModuleState();
    this.mul = { speed: 1, accel: 1, turn: 1, turret: 1 };
    this.levels = {};
    this.hp = this.stats.maxHp; // 结构值，与 maxHp 同义
    this.alive = true;
    this.shieldReady = false;
    this.shieldTimer = 0;
    this.absorbed = false;
    this.hurtFlash = 0;
    this.lastHit = null;
  }

  get maxHp() {
    return this.stats.maxHp;
  }

  get broken() {
    return brokenList(this.modules);
  }

  // 模块失效后按比值改写派生属性，保留升级已经乘过的倍率
  _applyModules() {
    const s = this.stats;
    const next = moduleEffects(this.modules, s);
    s.speedMul *= next.speed / this.mul.speed;
    s.accelMul *= next.accel / this.mul.accel;
    s.turnMul *= next.turn / this.mul.turn;
    s.traverseMul *= next.turret / this.mul.turret;
    this.mul = next;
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

  update(dt) {
    if (this.stats.shieldLevel > 0 && !this.shieldReady) {
      this.shieldTimer -= dt;
      if (this.shieldTimer <= 0) this.shieldReady = true;
    }
    if (this.hurtFlash > 0) this.hurtFlash -= dt;
  }

  // 命中结算：event = { amount, x,y,z, dx,dy,dz, kind, pen, pos, heading, turretYaw, rng }
  // 返回 { dealt, penetrated, text, moduleId, broke, absorbed }
  hit(event) {
    this.absorbed = false;
    if (!this.alive) return 0;
    if (typeof event === "number") {
      // 兼容旧调用与调试：直接扣结构，不走模块判定；返回实际扣除值
      this.absorbed = false;
      if (this.stats.shieldLevel > 0 && this.shieldReady) {
        this.shieldReady = false;
        this.shieldTimer = this.stats.shieldCooldown;
        this.absorbed = true;
        return 0;
      }
      this.hp = Math.max(0, this.hp - event);
      this.hurtFlash = 0.25;
      if (this.hp <= 0) this.alive = false;
      return event;
    }
    const ev = event;

    const res = resolveHit(ev, this.modules, ev.rng || Math.random);
    this.lastHit = res;

    // 护盾：只挡"击穿"，不挡未击穿的结构磨损（15 号文档 §6）
    if (this.stats.shieldLevel > 0 && this.shieldReady && res.penetrated) {
      this.shieldReady = false;
      this.shieldTimer = this.stats.shieldCooldown;
      this.absorbed = true;
      return { dealt: 0, penetrated: false, text: "护盾吸收", moduleId: res.moduleId, broke: null, absorbed: true };
    }

    if (res.structureLoss > 0) {
      this.hp = Math.max(0, this.hp - res.structureLoss);
      this.hurtFlash = 0.25;
    }
    if (res.broke) this._applyModules();
    if (this.hp <= 0) this.alive = false;
    return {
      dealt: res.structureLoss,
      penetrated: res.penetrated,
      text: res.text,
      moduleId: res.moduleId,
      broke: res.broke,
      absorbed: false
    };
  }

  // 返回实际回复量（被上限截断）
  heal(n) {
    const before = this.hp;
    this.hp = Math.min(this.stats.maxHp, this.hp + n);
    return this.hp - before;
  }
}
