// 全部数值配置。数值以设计文档为准，微调只改这里。
export const CFG = {
  player: {
    maxHp: 160,             // 虎式：100mm 首上 + 5 人车组，慢车必须能扛
    radius: 2.2,            // 车宽 3.7m，碰撞半径取半宽
    maxSpeed: 13.25,        // 47.7 km/h
    maxReverse: 2.47,       // 8.9 km/h，虎式的软肋
    accel: 6,               // 0→极速约 2.2s
    brake: 10,
    turnRate: 0.95,         // 54°/s，仍是炮塔的 4 倍
    turnHighSpeed: 0.62,
    turretRate: 0.2391,     // 13.7°/s（A 案：不做时间压缩）
    // 车体转向"带着炮塔走"的比例。车体 54°/s 是炮塔 13.7°/s 的 4 倍，
    // 100% 全连带会把炮塔甩到车后、松手要好几秒才回准星，所以只传 40%。
    turretDrag: 0.4,
    // 被车身带走的最大偏差（12.6°）。到上限就不再继续拖，保证松手后 1–1.5s 能回到瞄准方向。
    turretLagMax: 0.22,
    elevMin: -0.1396,       // -8°
    elevMax: 0.2793,        // +16°
    elevRate: 0.1292,       // 7.4°/s
    aimPlaneY: 1.2,
    aimFar: 90,             // 射线不落地时沿视线取点的距离
    muzzleY: 1.45,
    shieldRecharge: [14, 12, 10, 8]
  },
  cannon: {
    directDamage: 260,      // 88mm PzGr39：一炮解决除 Boss 外全部单位
    splashDamage: 120,
    splashRadius: 6.0,
    splashEdge: 0.3,
    reload: 9.0,            // A 案全拟真装填
    speed: 105,
    life: 1.6,
    radius: 0.3,
    groundY: 0.12
  },
  // MG34 同轴：A 案下升为主武器，弹链 60 发 / 换弹 2.2s
  // 机枪：同轴 MG34 + 炮塔顶部防空 MG34 共用一条弹链、一个射速闸门，
  // 每次扣扳机两挺各打一发（共消耗 2 发）。单发压到 4，保住 120 DPS。
  mg: { rate: 15, damage: 4, range: 50, spread: 0.008, ammo: 300, reload: 3.0 },
  // 防空枪架：独立偏航/俯仰，跟得住无人机绕圈（100°/s），抬头能到 85°
  aa: {
    rate: 15, damage: 4, range: 50, spread: 0.010,
    yawRate: 1.745, pitchRate: 1.396,
    pitchMin: -0.2094, pitchMax: 1.4835,
    armorMul: 0.5, mountY: 2.0
  },
  enemies: {
    drone: {
      hp: 22, speed: 11, radius: 0.9, score: 50, cost: 1, unlock: 1, weight: 1.0,
      height: 1.6, bodyH: 1.2, orbitMin: 11, orbitMax: 15,
      fireInterval: 1.4, burst: 1, burstGap: 0.16, bulletDamage: 5, bulletSpeed: 24
    },
    buggy: {
      hp: 70, speed: 13, radius: 1.5, score: 120, cost: 2.5, unlock: 2, weight: 0.8,
      bodyH: 1.9, orbitMin: 18, orbitMax: 24,
      fireInterval: 2.2, burst: 2, burstGap: 0.18, bulletDamage: 8, bulletSpeed: 30
    },
    kamikaze: {
      hp: 45, speed: 15, radius: 1.3, score: 90, cost: 2, unlock: 3, weight: 0.5, weightPerWave: 0.03,
      bodyH: 2.2, contactMargin: 0.3, blastRadius: 5, blastDamage: 30, deathBlastDamage: 40
    },
    mortar: {
      hp: 130, speed: 0, radius: 1.8, score: 180, cost: 3.5, unlock: 5, weight: 0.35,
      bodyH: 2.7, fireInterval: 3.2, flight: 1.6, blastRadius: 3.5, blastDamage: 22
    },
    boss: {
      hpBase: 700, hpPerTier: 300, speed: 4.5, radius: 4.2, bodyH: 4.6, score: 2000, cost: 0, dmgPerTier: 0.25,
      pause: 1.5,
      volley: { duration: 6, interval: 2.5, count: 3, spread: 0.14, damage: 10, blastRadius: 3, shellSpeed: 34 },
      charge: { warn: 1.0, duration: 1.6, speed: 30, damage: 30, margin: 0.5, knockback: 9 },
      rain: { duration: 4, count: 6, scatter: 9, flight: 1.8, blastRadius: 3.5, damage: 16 },
      summon: { below: 0.5, count: 3, interval: 12 }
    }
  },
  scaling: { hpPerWave: 0.14, dmgPerWave: 0.06 },
  director: {
    // A 案：清场速度降约 2.5×，预算与同屏上限一起下调
    budgetBase: 3, budgetPerWave: 1.4,
    capBase: 4, capPerWave: 1.0, capMax: 14,
    intervalBase: 1.8, intervalPerWave: 0.05, intervalMin: 0.6,
    bossEscort: 0.35,
    spawnMin: 48, spawnMax: 62, spawnRadius: 90, spawnMargin: 2, spawnRetries: 12, fallbackDelay: 0.5,
    introTime: 2.5
  },
  upgrades: {
    armorHp: 25,
    loaderMul: 0.85,
    heRadiusMul: 1.2, heDamageMul: 1.15,
    apMul: 1.25,
    mgDamageMul: 1.3, mgRateMul: 1.25,
    engineSpeedMul: 1.12, engineTurnMul: 1.15,
    repairMul: 1.5,
    traverseMul: 1.3,
    chainDamage: [25, 35, 45], chainRadius: [4, 5, 6], chainMaxDepth: 3,
    emergencyHeal: 40
  },
  pickup: {
    heal: 25, radius: 2.5, life: 20, blink: 4,
    dropChance: 0.12, lowHpChance: 0.35, lowHpThreshold: 0.3, bossDrops: 2
  },
  score: { comboWindow: 3.5, comboCap: 40, comboStep: 0.05, waveClear: 100, flawless: 150 },
  arena: {
    radius: 95, spawnRadius: 90, groundRadius: 118, clearRadius: 9,
    rocks: 14, cacti: 18, crates: 8, barrels: 10,
    rockMin: 2, rockMax: 5, cactusRadius: 0.6, crateRadius: 1.0, barrelRadius: 0.7,
    barrelDamage: 80, barrelBlastRadius: 6, barrelPlayerDamage: 25
  },
  camera: {
    back: 12.5, up: 6, lookAhead: 11, lookY: 1.6, fov: 55,
    posLambda: 8, yawLambda: 4, traumaDecay: 1.8, shakeMax: 0.8,
    mouseSens: 0.0032, pitchMin: -0.4, pitchMax: 1.05, lookUpLift: 18, camMinY: 1.5,
    // 按住 Z 的近机位（炮塔上方），见 docs/design/12-camera.md
    nearBack: 0.78, nearUp: 2.6, nearSide: 0.32, nearFov: 62, nearPlane: 0.3, nearLambda: 14,
    nearShake: 0.55, nearSens: 0.92, nearCenterLambda: 12, nearAlways: false,
    nearFlash: 0.8
  },
  render: { outline: 0.06, shadowSize: 2048, shadowHalf: 45, fogNear: 70, fogFar: 230 },
  time: { maxDt: 1 / 30, clearSlow: 0.35, clearTime: 0.6, deathSlow: 0.3, deathTime: 1.5 }
};
