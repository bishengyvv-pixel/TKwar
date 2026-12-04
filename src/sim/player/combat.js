// 玩家的生存状态：装甲、存活、护盾充能与受伤闪白。
// 纯逻辑（只依赖 config 与注入的属性工厂），不引用 Three.js。
import { CFG } from "../../config.js";

const P = CFG.player;

export class Combat {
  // makeStats：升级系统提供的属性工厂（每次重置都重新算一份）
  constructor(makeStats) {
    this.makeStats = makeStats;
    this.reset();
  }

  reset() {
    this.stats = this.makeStats();
    this.levels = {};
    this.hp = this.stats.maxHp;
    this.alive = true;
    this.shieldReady = false;
    this.shieldTimer = 0;
    this.absorbed = false;
    this.hurtFlash = 0;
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

  // 返回实际扣除的装甲；护盾抵挡时返回 0 并把 absorbed 置为 true
  hit(n) {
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

  // 返回实际回复量（被上限截断）
  heal(n) {
    const before = this.hp;
    this.hp = Math.min(this.stats.maxHp, this.hp + n);
    return this.hp - before;
  }
}
