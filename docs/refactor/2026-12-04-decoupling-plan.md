# 解耦重构方案（2026-12-04）

> 目标：把当前"按文件分层、按对象直连"的实现，重构成**职责单一、依赖单向、可单测**的类与模块集合；在不改变玩法、不增加运行时依赖、不降低帧率的前提下，达到 SOLID。

---

## 1. 约束与不变量

重构期间以下东西**不许变**：

| 不变量 | 原因 |
| --- | --- |
| 玩法、数值、手感完全一致 | 这是可玩的游戏，不是练手项目 |
| 单文件构建产物（`dist/game.js`，IIFE） | 双击即玩是核心交付形态 |
| 运行时零依赖、零网络、零资源文件 | 同上的前提 |
| draw calls 不增加（当前 48–67） | 池化/实例化的收益不能被拆散 |
| 每帧零分配（热点路径） | 60 FPS 目标；拆分不能引入 per-frame `new` |
| `window.__game` 调试 API | 无头冒烟测试依赖它 |
| 无头浏览器里 600 帧行为快照 | 行为等价的验收依据 |

**明确不做**：不引入 ECS 框架、不引入 DI 容器、不整体迁移 TypeScript、不重写渲染管线。这些是"看起来 SOLID"的过度工程，收益远低于成本。类型安全用 JSDoc typedef 渐进补齐（见 §9）。

---

## 2. 现状诊断

### 2.1 复杂度热点（按函数内聚度排序）

| 位置 | 行数 | 一个函数里混了几件事 |
| --- | --- | --- |
| `src/ui/hud.js` `Hud.update` 134–344 | 210 | 装甲、护盾、波次、Boss 血条、得分、连击、装填环、雷达、受伤指示、低血、横幅、toast、准星 |
| `src/render/environment.js` `buildEnvironment` 104–228 | 124 | 天空球、太阳、云、地面、台地、岩石、仙人掌、木箱、油桶、贴花、灯光、阴影 |
| `src/game/enemies.js` `EnemyManager.update` 126–238 | 112 | AI 分发、绕圈、脱困、开火、Boss 状态、击退、模型同步 |
| `src/render/vfx.js` `Vfx.burst` 271–365 | 94 | 爆炸配色、粒子数量、速度、重力、贴花、飘字、音效触发 |
| `src/game/player.js` `Player.update` 86–171 | 85 | 输入、加速、转向、碰撞、击退、炮塔瞄准、装填、两种武器开火、特效触发 |
| `src/game/enemies.js` `_boss` 309–388 | 79 | 四段招式状态机 + 转向 + 预警线 + 召唤 |
| `src/game/projectiles.js` `fireMg` 83–160 | 77 | 散布、射线求交、目标选择、伤害、摧毁道具、弹道渲染、音效 |
| `src/game/projectiles.js` `_shellImpact` 222–298 | 76 | 直接伤害、溅射、击退、命中统计、油桶链爆、特效 |
| `src/game/enemies.js` `_render` 624–694 | 70 | 旋翼/车轮实例池、炮塔朝向、受击闪白、Boss 预警线 |

### 2.2 结构性问题

1. **上帝对象 `Game`**：74 行构造函数里 new 出 20 个子系统，每个子系统都持有 `this.game` 再反查 `game.player / game.enemies / game.score / game.vfx / game.world / game.sfx`。实测 **8 个模块共 44 处** `game.xxx` 直取（enemies 13、menus 11、director 5、player 3、pickups 2、projectiles 2、hud 2、main 5）——任何人改一个字段名都要全库搜。
2. **逻辑与表现交织**：`player/enemies/projectiles/pickups` 既算规则又管 Three.js 模型（建、同步、销毁），所以这 4 个文件无法被单测，31 个测试全落在另外 7 个纯模块上。
3. **运行时双向依赖**：`enemies` 通过 `this.game.projectiles.fireBullet/fireMortar/_barrelBlast` 打炮，`projectiles` 又通过 `g.enemies.list/damage/knockback` 结算命中。不是静态 import 环（两边没有互相 import），而是"靠 `Game` 当中转站"的双向依赖——比 import 环更难发现，也更难单测；`_barrelBlast` 这种私有方法被跨模块直接调用，说明边界已经失守。
4. **隐式契约**：`player.absorbed`、`e.selfDestruct`、`e.boss.phase`、`score.waveDamaged` 被外部直接读写，无类型、无断言、无文档。
5. **状态散落**：`state` 是字符串，`TITLE/PLAYING/PAUSED/UPGRADE/GAMEOVER` 的判断分散在 `frame/pause/resume/chooseUpgrade/_keys` 五处；`phase` 又有 `INTRO/ACTIVE/CLEAR/DEATH` 四个值，其中 `_openUpgrade` 忘了清 `phase`（已实测）。
6. **没有强制约束**：无 lint、无 import 边界规则，重构只能靠自觉。

---

## 3. 目标架构

### 3.1 目录与分层（单向依赖）

```
src/
  config.js                     # 数值（暂不拆，94 行不值得动）
  core/                         # 叶子工具，零业务依赖
    math.js  rng.js  input.js  audio.js
    events.js                   # 新增：最小事件总线

  sim/                          # ★ 纯逻辑，禁止 import three / DOM / render / ui
    entities/
      player-state.js           # 玩家数值与状态（hp/stats/位置/朝向/装填）
      enemy-state.js            # 敌人记录 + 工厂函数（不含模型）
    movement.js                 # orbit / seek / 脱困 / 击退衰减
    collision/
      separate.js               # 圆分离 + 边界夹取（含 heavy 规则）
      contacts.js               # 接触判定（自爆车 / Boss 冲撞），先于分离
    combat/
      damage.js                 # enemyScale / splashDamage / applyDamage
      chain.js                  # 连锁爆炸（递归深度，原有规则）
      shield.js                 # 护盾充能（原来散在 player 里）
    ai/
      index.js                  # AI 注册表：type → strategy
      drone.js  buggy.js  kamikaze.js  mortar.js
      boss/
        controller.js           # 阶段机骨架（enter/update/exit）
        phases/volley.js  pause.js  warn.js  charge.js  rain.js
    waves/
      wave-plan.js              # waveSpec（已有，纯函数）
      spawn-point.js            # spawnPoint（已有，纯函数）
      scheduler.js              # Director 的调度部分（pending/interval/cap/delayed）
      director.js               # 对外门面：startWave / update / remaining
    score.js                    # ScoreKeeper（原 Score）
    pickups-logic.js            # 掉落概率与生命周期（不含模型）

  render/                       # ★ 只负责"造"和"同步"，不含规则
    toon.js
    models/
      index.js  shared.js       # SpinPool、几何、PALETTE
      tank.js drone.js buggy.js kamikaze.js mortar.js boss.js pickup.js
    environment/
      index.js                  # 门面，保持现有 API
      sky.js terrain.js props.js placement.js
    vfx/
      index.js                  # 门面
      layer.js  decals.js  floaters.js  recipes.js
    view/
      player-view.js            # 车体/炮塔/履带/后坐
      enemy-view.js             # 模板克隆 + 旋翼车轮 + 闪白
      boss-view.js              # 炮塔指向 + 冲刺预警线
    camera.js

  game/                         # ★ 编排层：调 sim、驱动 view、连事件
    game.js                     # 组合根，目标 ≤150 行
    session.js                  # 开局 / 重开 / 波次推进
    state-machine.js            # TITLE/PLAYING/PAUSED/UPGRADE/GAMEOVER
    wave-phase.js               # INTRO/ACTIVE/CLEAR/DEATH
    player/
      motor.js                  # 移动与碰撞
      weapons.js                # 主炮/机枪冷却与开火
      combat.js                 # 受伤、护盾、治疗
      controller.js             # 组合上述三个 + 视图
    projectiles/
      system.js                 # 池注册与遍历
      shell.js bullet.js boss-shell.js mortar.js warning.js
      impact.js                 # 命中结算（纯逻辑 + 注入副作用）
    enemy-manager.js            # spawn/update/kill/list（只编排，不写 AI）
    pickups.js                  # 模型 + 生命周期胶水
    upgrades.js                 # 保持不变（已经是数据驱动的好例子）
    storage.js

  ui/
    hud/
      index.js                  # Hud：组装 widget + 每帧生成 view-model
      model.js                  # buildHudModel(game) 纯函数
      widgets/{armor,shield,wave,boss-bar,score,reload,radar,damage,toast,banner,crosshair}.js
    menus.js

  bootstrap.js                  # WebGL 检查、错误面板、context lost、resize
  debug.js                      # window.__game 调试钩子
  main.js                       # 仅：new Game，boot()
  dev/lineup.js
```

### 3.2 依赖规则（用 eslint 强制）

| 层 | 允许 import | 禁止 |
| --- | --- | --- |
| `core/**` | 无 | 一切业务模块 |
| `sim/**` | `config`、`core/{math,rng}` | `three`、DOM、`render`、`ui`、`game` |
| `render/**` | `config`、`core/*`、`three` | `sim`、`game`、`ui` |
| `ui/**` | `config`、`core/*`、`sim` 的只读类型 | 直接调 `game` 业务方法（改为注入 commands） |
| `game/**` | 任意下层 | `ui`（除注入的 commands） |
| `main.js` | 全部 | — |

---

## 4. 五个核心手法

### 4.1 用端口（port）替代 `this.game`

每个子系统只接收它真正用到的能力，构造函数参数即契约：

```js
// game/enemy-manager.js
new EnemyManager({
  scene,                 // THREE.Group 容器
  player,                // { pos, radius, alive } 只读
  nav,                   // { resolve(pos, r), raycast(...) }（World 的子集）
  viewFactory,           // (type) => EnemyView
  bus,                   // EventBus
  spawnProjectile,       // (kind, args) => void
});
```

`EnemyManager` 不再知道 `score / pickups / vfx / audio` 的存在；击杀只 `bus.emit("enemy:killed", { enemy, byPlayer })`。

**收益**：`enemies ↔ projectiles` 的环消失；每个类可单独构造测试；改 `Game` 字段不再波及全库。

### 4.2 最小事件总线（只用于离散事件）

`core/events.js`：

```js
export class EventBus {
  constructor() { this.map = new Map(); }     // type -> Set<fn>
  on(type, fn) { ... return () => this.off(type, fn); }
  emit(type, payload) { for (const fn of this.map.get(type) ?? []) fn(payload); }
}
```

事件表（**只在击杀/命中/开火/拾取/波次这些离散点触发，不在每帧每敌上触发**）：

| 事件 | 负载 | 订阅者 |
| --- | --- | --- |
| `enemy:hit` | `{ enemy, damage, kind }` | 飘字、命中音效、命中统计 |
| `enemy:killed` | `{ enemy, byPlayer }` | 得分、掉落、连锁爆炸、爆炸特效 |
| `player:hit` | `{ damage, dir }` | HUD 受伤方向、震屏、音效 |
| `player:died` | `{}` | 状态机、结算 |
| `shot` | `{ kind }` | 命中率统计、音效、后坐 |
| `wave:cleared` | `{ wave, flawless }` | 得分、HUD、慢动作 |
| `pickup` | `{ x, z, amount }` | 飘字、音效 |

**性能**：事件只在离散时刻触发（每秒最多几十次），`Set` 遍历成本可忽略；绝不在 `update` 里逐实体 emit。

### 4.3 状态机显式化

```js
// game/state-machine.js
const STATES = {
  TITLE:    { enter(g) { g.menus.showTitle(); g.input.unlock(); },
              exit(g)  { g.menus.hideTitle(); },
              update() {} },
  PLAYING:  { enter(g) { g.input.lock(); }, exit(g) { g.input.unlock(); },
              update(g, dt, real) { g.session.update(dt, real); } },
  PAUSED:   { ... },
  UPGRADE:  { enter(g) { g.menus.showUpgrade(g.choices); }, ... },
  GAMEOVER: { enter(g) { g.menus.showOver(g.runStats); }, ... },
};
class StateMachine {
  constructor(game, initial) { this.game = game; this.current = initial; }
  go(name) { this.current.exit?.(this.game); this.current = STATES[name]; this.current.enter?.(this.game); }
  update(dt, real) { this.current.update?.(this.game, dt, real); }
}
```

波次阶段同样处理：`INTRO` / `ACTIVE` / `CLEAR` / `DEATH` 各一个对象，`phase.enter/update/exit`。这样 `_openUpgrade` 忘记清 `phase` 这类 bug 从结构上消失。

Boss 招式用**独立阶段类 + 统一骨架**：

```js
class BossPhase {
  constructor(boss, ctx) { this.boss = boss; this.ctx = ctx; this.t = 0; }
  update(dt) { this.t += dt; return this.tick(dt); }   // 返回下一阶段或 null
  exit() {}
}
class VolleyPhase extends BossPhase { tick(dt) { /* 6s，每 2.5s 三连发 */ return this.t >= 6 ? new PausePhase(...) : null; } }
```

### 4.4 策略模式：敌人与弹道

敌人类型从 `switch (e.type)` 改为注册表：

```js
// sim/ai/index.js
export const AI = {
  drone: droneAI, buggy: buggyAI, kamikaze: kamikazeAI, mortar: mortarAI, boss: bossAI,
};
// sim/ai/drone.js
export const droneAI = {
  update(e, ctx, dt) {
    orbit(e, ctx, dt, e.def.orbitMin, e.def.orbitMax);
    if ((e.fire -= dt) <= 0) { e.fire = e.def.fireInterval; ctx.fire(e, "bullet"); }
  },
};
```

新增敌人 = 加 `config.enemies.<id>` + 一个 AI 文件 + 一个 `models/<id>.js` + 注册一行；**不再改 `EnemyManager`**（OCP）。

弹道同理：`ShellPool / BulletPool / BossShellPool / MortarPool` 各自实现 `spawn / update / clear`，`ProjectileSystem` 只负责遍历与共享的 `ImpactResolver`。

### 4.5 视图模型：HUD 与仿真解耦

```js
// ui/hud/model.js —— 纯函数，可在 node 里断言
export function buildHudModel(g) {
  return {
    armor: { cur: g.player.hp, max: g.player.stats.maxHp },
    wave: { n: g.wave, remaining: g.director.remaining, boss: g.bossInfo },
    score: { value: g.score.value, combo: g.score.combo, mult: g.score.multiplier },
    reload: { p: g.player.reloadRatio },
    radar: buildRadarBlips(g),          // 纯函数，另有单测
    hurt: g.hurtDirs,
  };
}
// ui/hud/widgets/armor.js
export class ArmorWidget {
  constructor(root) { this.el = root.querySelector("#armor"); }
  update(m) { this.el.style.width = (100 * m.cur / m.max) + "%"; ... }
}
```

`Hud.update` 从 210 行变成"生成 model + 转发给 11 个 widget"，每个 widget ≤40 行。

---

## 5. 逐模块方案（前后对比）

| 模块 | 现在 | 重构后 | 关键点 |
| --- | --- | --- | --- |
| `main.js` 544 行 | Game 什么都干 | `game.js` ≤150（组合根）+ `session.js`（开局/波次）+ `state-machine.js` + `bootstrap.js` + `debug.js` | Game 只保留"接线 + 每帧调用顺序" |
| `enemies.js` 711 行 | 生成/AI/碰撞/掉落/渲染 | `enemy-manager` ≤200 + 5 个 AI 文件（各 ≤80）+ `collision/*` + `combat/chain` + `render/view/enemy-view` + `boss/` 6 个文件 | 最大文件从 711 → ≤200 |
| `player.js` 220 行 | 一个类全包 | `motor`（移动/碰撞/击退）+ `weapons`（冷却/开火）+ `combat`（伤害/护盾/治疗）+ `controller` + `player-view` | 护盾充能可单测 |
| `projectiles.js` 431 行 | 4 种弹道 + 结算 | `system` + 4 个池 + `impact`（纯）+ `warning` | `impact` 接收回调，可单测 |
| `hud.js` 344 行 | 一个 update 210 行 | `model.js`（纯）+ 11 个 widget | 雷达投影单独成纯函数 |
| `environment.js` 462 行 | 一个函数建全场 | `sky/terrain/props/placement` + 门面 | 门面 API 不变，`World` 不受影响 |
| `models.js` 570 行 | 7 个模型 + 池 | `models/*` 每模型一个文件 + `shared` | 纯机械拆分，可并行 |
| `vfx.js` 472 行 | 池 + 配方混在一起 | `layer/decals/floaters` + `recipes`（每种爆炸一个函数） | 配方可被玩法层复用 |
| `director.js` 140 行 | 规格 + 调度 + 兜底 bug | `wave-plan` + `spawn-point` + `scheduler` + 门面 | 修 bug 只需改 scheduler 并补测 |
| `score.js` 54 行 | Score 兼 combo/统计 | 保持（已够小），仅改名为 `ScoreKeeper` | 不动 |

---

## 6. 迁移计划

每个阶段都可独立提交、可运行、可回滚；**先有测试再动刀**。

| 阶段 | 内容 | 产出 | 工期 | 风险 |
| --- | --- | --- | --- | --- |
| **P0 安全网** | 把本轮 CDP 帧步进脚本固化成 `tests/smoke/browser-smoke.mjs`；补 `waveSpec` 1–12 波快照、`applyUpgrade` 矩阵、`splashDamage` 边界；记录基线（draw calls / 体积 / 600 帧快照） | 可重复的行为基线 | 0.5d | 无 |
| **P1 纯逻辑拆分** | `sim/waves/*`（含修兜底 bug）、`sim/score`、`sim/combat/damage`、`sim/collision`、`world` 拆 `ObstacleIndex` + `Bounds` | 5 个可测类，单测 ≥50 | 1d | 低 |
| **P2 HUD** | `buildHudModel` + 11 个 widget + 雷达纯函数 | `hud.js` 344 → ≤60 | 1d | 低（DOM id 不变） |
| **P3 Player** | motor/weapons/combat/controller/view | 4 个类 + 视图 | 1d | 中（手感敏感） |
| **P4 敌人** | AI 策略 + movement + collision + manager + view；Boss 阶段机 | 最大文件 ≤200 | 2–3d | 高（Boss 行为） |
| **P5 弹道** | 4 个池 + impact + warning | 431 → 5×≤100 | 1.5d | 中 |
| **P6 组合根** | `game.js` / `session.js` / `state-machine.js` / `bootstrap.js` / `debug.js` | Game ≤150 | 1d | 中 |
| **P7 事件化** | 接入 EventBus，删掉 enemies→score/pickups 等直连；解除循环 import | 零 `this.game` | 1d | 中 |
| **P8 渲染工厂** | models/environment/vfx 拆文件，API 不变 | 每个文件 ≤150 | 1d | 低（机械） |
| **P9 收尾** | eslint（`max-lines`/`max-lines-per-function`/`no-restricted-imports`）、CI、删兼容层、更新 README | 约束落地 | 0.5d | 低 |

合计约 **10–12 人日**。P1–P3 就能拿到 70% 的可读性收益；P4 是最大也最值得的一块。

### 建议的提交粒度

```
refactor(sim): 抽出 wave-plan / spawn-point / scheduler，修复兜底重复刷怪
refactor(sim): 抽出 DamageModel 与 CollisionRules，补单测
refactor(ui): HUD 改为 view-model + widget
refactor(player): 拆 motor / weapons / combat，同步 player-view
refactor(enemy): AI 策略化，抽出 movement 与 collision
refactor(boss): 招式阶段机独立成模块
refactor(projectile): 按弹种拆池，抽出 impact 结算
refactor(core): 引入 EventBus，解除 enemies↔projectiles 循环
refactor(game): Game 降为组合根，新增 state-machine / session / bootstrap
chore: eslint 边界规则 + CI
```

---

## 7. 验收标准

| 指标 | 现状 | 目标 |
| --- | --- | --- |
| 最大单文件 | 711 行（enemies） | ≤220 行 |
| 最大单函数 | 210 行（Hud.update） | ≤60 行 |
| `main.js` | 544 行 | ≤150 行 |
| `this.game` 直取 | 8 文件 44 处 | 0 处（端口注入） |
| 运行时双向依赖 | enemies ↔ projectiles | 0（经事件/端口单向） |
| 单测数量 | 31 | ≥80（sim 层全覆盖） |
| 行为等价 | — | 固定 seed 600 帧快照逐字段一致 |
| draw calls | 48–67 | 不增加 |
| 构建产物 | 613,584 B | ±5% |
| 帧预算 | 每帧零分配 | 不变 |

行为等价的验证方式：`tests/smoke/browser-smoke.mjs` 固定 `seed`、固定按键序列、固定 600 帧，输出 `state_()` 的完整 JSON；重构前后 diff 为空即通过。

---

## 8. 风险与反模式

| 风险 | 表现 | 对策 |
| --- | --- | --- |
| 池化对象 vs 类实例 | 每帧 `new` 导致 GC 抖动 | 所有实体类提供 `reset()` 复用；池只 `new` 一次（现有做法，保留） |
| 事件总线进热路径 | 每帧每敌 emit，字符串查表 | 只允许离散事件；每帧状态用直接调用 |
| 拆分后子类仍互相引用 | 双向依赖从"文件内"换到"模块间"，只是搬了家 | 端口注入 + eslint `import/no-cycle` 与 `no-restricted-imports` 双向锁 |
| 视图与模型不同步 | 敌人移到新模块后不显示/位置错 | 每个阶段跑一次无头冒烟 + 截图对比 |
| 手感回归 | 拆 player 后加速/转向数值不对 | P3 前后录制固定输入的位移轨迹并 diff |
| 过度设计 | 为 12 个升级写工厂/接口 | 升级系统已经足够好，不动；只对"确实有 4+ 变体"的地方用策略模式 |

---

## 9. 可选项（做完主线再考虑）

1. **JSDoc 类型**：给端口与实体加 `@typedef`，配 `tsc --checkJs --noEmit` 做类型检查（不产出 JS，零运行时成本）。
2. **迁移 TypeScript**：esbuild 原生支持 `.ts`，但 5000 行迁移约 3–4 人日，收益在类型安全；建议先用 JSDoc 过渡。
3. **配置分文件**：`config/{player,enemies,director,...}.js`，只在配置超过 200 行时再做。
4. **性能剖析**：拆完后用 `renderer.info` + `performance.mark` 做一次逐系统耗时统计，确认拆分没有引入额外开销。

---

## 10. 一句话总结

> 先补行为基线，再按"纯逻辑 → HUD → 玩家 → 敌人 → 弹道 → 组合根"的顺序，把**规则**搬进可单测的 `sim/`，把**表现**留在 `render/`，用**端口 + 事件**切断对 `Game` 的直连，用**状态机 + 策略**消灭 `switch` 与超长函数；每一步都保持可运行、可回滚，最后用 lint 边界规则锁住架构。
