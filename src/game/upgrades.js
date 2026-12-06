// 升级定义、抽取与应用。纯逻辑，不依赖 Three.js。
import { CFG } from "../config.js";

const U = CFG.upgrades;

export const UPGRADES = [
  {
    id: "armor", name: "复合装甲", max: 5, icon: "盾",
    describe: () => "最大装甲 +25，并立即修复 25",
    apply(p) {
      p.stats.maxHp += U.armorHp;
      p.hp = Math.min(p.stats.maxHp, p.hp + U.armorHp);
    }
  },
  {
    id: "loader", name: "快速装填", max: 5, icon: "装",
    describe: () => "主炮装填时间 -15%",
    apply(p) { p.stats.reload *= U.loaderMul; }
  },
  {
    id: "he", name: "高爆弹", max: 4, icon: "爆",
    describe: () => "爆炸范围 +20%，爆炸伤害 +15%",
    apply(p) {
      p.stats.splashRadius *= U.heRadiusMul;
      p.stats.splashDamage *= U.heDamageMul;
    }
  },
  {
    id: "ap", name: "穿甲弹芯", max: 5, icon: "穿",
    describe: () => "主炮直接伤害 +25%",
    apply(p) { p.stats.directDamage *= U.apMul; }
  },
  {
    id: "mgdmg", name: "双联机枪", max: 5, icon: "枪",
    describe: () => "机枪伤害 +30%",
    apply(p) { p.stats.mgDamage *= U.mgDamageMul; }
  },
  {
    id: "mgrate", name: "速射机枪", max: 4, icon: "速",
    describe: () => "机枪射速 +25%",
    apply(p) { p.stats.mgRate *= U.mgRateMul; }
  },
  {
    id: "engine", name: "涡轮引擎", max: 4, icon: "擎",
    describe: () => "移动速度 +12%，转向 +15%",
    apply(p) {
      p.stats.speedMul *= U.engineSpeedMul;
      p.stats.turnMul *= U.engineTurnMul;
    }
  },
  {
    id: "repair", name: "战场维修", max: 3, icon: "修",
    describe: () => "维修包回复 +50%，拾取范围 +50%",
    apply(p) {
      p.stats.repairMul *= U.repairMul;
      p.stats.pickupMul *= U.repairMul;
    }
  },
  {
    id: "traverse", name: "稳定器", max: 3, icon: "稳",
    describe: () => "炮塔转速 +30%",
    apply(p) { p.stats.traverseMul *= U.traverseMul; }
  },
  {
    id: "shield", name: "电磁护盾", max: 4, icon: "护",
    describe: (lv) => "获得抵挡一次伤害的护盾，充能 " + CFG.player.shieldRecharge[lv - 1] + " 秒",
    apply(p, lv) {
      p.stats.shieldLevel = lv;
      p.stats.shieldCooldown = CFG.player.shieldRecharge[lv - 1];
    }
  },
  {
    id: "chain", name: "连锁爆炸", max: 3, icon: "链",
    describe: (lv) => "被击毁的敌人爆炸：" + U.chainDamage[lv - 1] + " 伤害，半径 " + U.chainRadius[lv - 1],
    apply(p, lv) {
      p.stats.chainLevel = lv;
      p.stats.chainDamage = U.chainDamage[lv - 1];
      p.stats.chainRadius = U.chainRadius[lv - 1];
    }
  },
  {
    id: "scavenger", name: "战地回收", max: 3, icon: "回",
    describe: (lv) => "每次击杀回复 " + lv + " 装甲",
    apply(p, lv) {
      p.stats.scavengerLevel = lv;
      p.stats.killHeal = lv;
    }
  }
];

export const EMERGENCY = { id: "emergency", name: "紧急维修", icon: "急", describe: () => "立即回复 40 装甲" };

export function makePlayerStats() {
  const P = CFG.player;
  const C = CFG.cannon;
  const M = CFG.mg;
  return {
    maxHp: P.maxHp,
    speedMul: 1,
    accelMul: 1,
    turnMul: 1,
    traverseMul: 1,
    reload: C.reload,
    directDamage: C.directDamage,
    splashDamage: C.splashDamage,
    splashRadius: C.splashRadius,
    mgDamage: M.damage,
    mgRate: M.rate,
    repairMul: 1,
    pickupMul: 1,
    shieldLevel: 0,
    shieldCooldown: 0,
    chainLevel: 0,
    chainDamage: 0,
    chainRadius: 0,
    scavengerLevel: 0,
    killHeal: 0
  };
}

export function levelOf(levels, id) {
  return levels[id] || 0;
}

// 从未满级的升级里抽 count 个不同的 id；一个都没有时返回紧急维修
export function rollChoices(levels, rng, count = 3) {
  const pool = UPGRADES.filter((u) => levelOf(levels, u.id) < u.max).map((u) => u.id);
  const out = [];
  while (out.length < count && pool.length) {
    const i = Math.floor(rng.next() * pool.length);
    out.push(pool.splice(i, 1)[0]);
  }
  return out.length ? out : [EMERGENCY.id];
}

// player = { hp, stats, levels }；返回是否生效
export function applyUpgrade(player, id) {
  if (id === EMERGENCY.id) {
    player.hp = Math.min(player.stats.maxHp, player.hp + U.emergencyHeal);
    return true;
  }
  const def = UPGRADES.find((u) => u.id === id);
  if (!def) return false;
  const lv = levelOf(player.levels, id);
  if (lv >= def.max) return false;
  def.apply(player, lv + 1);
  player.levels[id] = lv + 1;
  return true;
}
