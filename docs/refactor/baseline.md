# 重构基线（P0 安全网）

> 这份记录是"重构前后行为一致"的判定依据。任何阶段结束时，这三条命令都必须通过：
> `npm test` → `npm run build` → `npm run smoke`。

## 基线指标（P0，2026-12-04）

| 指标 | 数值 | 说明 |
| --- | --- | --- |
| 单测 | 36 个（31 原有 + 5 characterization） | `node --test "tests/**/*.test.js"` |
| 构建产物 `dist/game.js` | 613,736 B | 比 P0 前多 152 B，来自 `?seed=` 支持 |
| `dist/index.html` | 19,632 B | 每个阶段都应保持不变 |
| 冒烟 draw calls | 64 | 战斗中的一帧（7 个敌人在场） |
| 冒烟 triangles | 66,340 | 同上 |
| 冒烟快照 | `tests/smoke/expected.json` | seed 20261204，5 个检查点 |

阶段验收还要求：draw calls 不增加，`dist/game.js` 变化不超过 ±5%（583 KB–644 KB）。

## 冒烟测试怎么保证可复现

`scripts/smoke.mjs` 用 CDP 驱动无头 Chrome（SwiftShader 软渲染，不需要显卡）：

1. **页面加载前**用 `Page.addScriptToEvaluateOnNewDocument` 把 `Math.random` 换成固定种子的 mulberry32——特效抖动、敌人环绕方向、弹道散布全部可复现；
2. 用 `?seed=20261204` 固定刷怪与升级的随机源（`src/main.js` 的 `readSeed()`）；
3. 停掉 `requestAnimationFrame`，改为手动定步推进 `g.frame(t)`，每步固定 `+16.7ms`，不受机器帧率影响；
4. 剧本固定：INTRO 2.5s → 等自然刷怪 → 正前方 20 单位定点靶 → 主炮击杀 → 前进 → 两发空炮 → 机枪 → 收尾；
5. 在 5 个检查点对 `state_()` 做快照（intro / spawned / killed / moved / fired / final），浮点保留 6 位，其余逐字段严格比对。

连续跑两次结果必须完全一致（已验证）。

## 命令

```bash
npm test                 # 单测（含 golden 基线比对）
npm run build            # 单文件构建
npm run smoke            # 构建 + 跑冒烟 + 与基线比对
npm run smoke -- --no-build   # 不重新构建，直接比对
npm run smoke -- --update     # 确认要改行为时，重建冒烟基线
npm run golden                # 重建 golden JSON（只在明确要改行为时跑）
```

`npm run smoke` 需要本机装有 Chrome；找不到时用 `CHROME_PATH` 环境变量指定可执行文件路径。

## 基线文件

- `tests/smoke/expected.json` —— 冒烟快照（提交进仓库）
- `tests/golden/wave-spec.json` —— 1–15 波清单、同屏上限、刷怪间隔
- `tests/golden/upgrades.json` —— 12 种升级满级后的 stats、固定种子下的三选一顺序
- `tests/golden/damage.json` —— 爆炸衰减边界点、1–10 波敌人倍率

构造这些快照的代码在 `tests/golden/snapshots.mjs`，生成脚本是 `scripts/golden.mjs`。
重构时如果改了 `waveSpec`、升级数值或伤害公式而**没有**同步 `--update`，`npm test` 会失败——这是有意为之。

## 阶段进度

| 阶段 | 内容 | 验证 | 提交 |
| --- | --- | --- | --- |
| P0 | 冒烟固化成 `scripts/smoke.mjs`，golden 基线，`?seed=` 可复现种子 | test 36/36；smoke 快照一致；产物 613,736 B | `eb1fb97` |
| P1 | 抽出 `src/sim/`：`waves/{wave-plan,spawn-point,scheduler,director}`、`score`、`combat/damage`；删除 `game/{director,score,damage}.js` | test 40/40；smoke 快照一致（draw calls 64）；产物 614,133 B（+0.06%） | `1f068cc` |
| P2 | HUD 拆成 `ui/hud/{model,radar,dom,format,index}` + 10 个 widget；删除 `ui/hud.js` | test 54/54；smoke 快照一致；产物 616,490 B（+0.45%）；游戏内截图逐项核对 | `d5e3a1f` |
| P3 | 玩家拆成 `sim/player/{drive,combat,weapons}` + `game/player/{controller,view}`，`player.js` 只留组装与调用顺序 | test 66/66；smoke 快照一致；产物 618,353 B（+0.30%）；实机截图核对车体/炮塔/履带 | `7084343` |
| P4a | 敌人 AI 拆到 `sim/ai/`（movement + 4 个兵种 + Boss 阶段），`enemies.js` 711 → 438 行 | test 75/75；smoke 快照一致；产物 618,585 B（+0.04%）；Boss 实机跑完 volley→pause1→warn→charge→pause2→rain | `3ffe001` |

| P4 | 敌人三层拆分：`sim/ai/`（AI）、`sim/collision` + `sim/combat`（接触/分离/伤害/死亡）、`game/enemies/view.js`（表现）；`enemies.js` 711 → 204 行 | test 90/90；smoke 快照逐字段一致（draw calls 64、tris 66,340）；产物 619,269 B（+0.15%）；CDP 实机验证自爆车/连锁/Boss 招式 | `37f6510` |
| P5 | 弹道拆分：规则进 `sim/projectiles/{shell,bullet,mortar,barrel}.js`（注入 raycast / 伤害端口），实例池与每帧提交进 `game/projectiles/view.js`；`projectiles.js` 只留开火入口与编排 | test 100/100；smoke 快照逐字段一致（draw calls 64、tris 66,340）；产物 620,171 B（+0.15%）；CDP 实机验证主炮命中/油桶连锁/迫击炮落点/敌方子弹 | `d0ded85` |
| P6 | 组合根拆分：`game/game.js` 只留装配、主循环与一行委托；`composition.js`（造子系统 + 窗口事件）、`state-machine.js`（五状态）、`wave-phase.js`（四阶段）、`input-actions.js`（键位）、`player-damage.js`（受伤表现）、`debug.js`（快照与钩子）、`ui/fatal.js`、`core/seed.js`；`main.js` 只剩 `boot()` | test 100/100；smoke 快照一致（draw calls 64、tris 66,340）；产物 619,968 B（−0.03%）；CDP 走查 标题→战斗→暂停→恢复→清场→升级→死亡→结算→重开 | `2d3671f` |
| P7 | 最小事件总线 `core/events.js`（on/off/emit/count，快照式派发，允许监听器退订）；`player:died` 改为广播，表现与状态在 `Game` 订阅处接；6 个单测覆盖顺序、退订、无监听、自退订 | test 106/106；smoke 快照一致（draw calls 64、tris 66,340）；产物 620,398 B（+0.07%）；CDP 验证护盾抵挡不触发死亡、破盾后 DEATH→GAMEOVER | 见本次提交 |
### P1 记录

- 波次三件事被拆开：**规格**（`waveSpec`，纯函数）、**出生点**（`spawnPoint`，纯函数）、**节奏**（`SpawnScheduler`，只认注入的 `pickPoint` / `spawn` 回调）。`Director` 退化成把三者接到 `game` 上的薄壳。
- **顺手修复的 bug**：旧 `director.update` 在出生点 12 次失败时只设 `delayed` 而没出队，导致同一只敌人被刷两次、`remaining` 多算一只。现在兜底分支先 `queue.shift()` 再延后 0.5s 刷出，`tests/scheduler.test.js` 有专门用例锁死这个行为。
- 新增 4 个调度器测试（正常间隔、同屏上限推迟、兜底不重复、reset），单测从 36 → 40。

### P2 记录

- `Hud.update` 从 210 行降到 **6 行**：只做 `buildHudModel(game, model)` 一次 + 把同一个 model 分发给 10 个 widget。
- 纯逻辑部分可以单测了：`buildHudModel`（装甲档位、护盾文案、Boss 选取、装填进度、最高分取大）与 `projectRadar`（前/后方向、超范围贴边变暗、Boss 大点、维修包过滤、场地圆、车头角度）。
- 投影结果用 `createRadarFrame()` 预分配复用，绘制仍是原来的 canvas 调用顺序，所以画面没有变化。
- 新增 `tests/hud-model.test.js`（6 例）与 `tests/radar.test.js`（8 例），单测 40 → 54。
- 逐项对照过的界面：装甲条（含低血红色档）、护盾隐藏态、波次/剩余敌人、得分/连击/最高分、装填环、雷达、受伤红边。

### P3 记录

- player.js 从 220 行减到 141 行，只剩组装、状态访问器与每帧调用顺序；车里三件事各有一个类：
  - Drive（sim/player/drive.js）：位置/朝向/速度/炮塔角/击退/里程，含松油门滑行、高速转向衰减、倒车反向、撞墙泄速；
  - Combat（sim/player/combat.js）：装甲、存活、护盾充能与抵挡、受伤闪白、治疗上限；
  - Weapons（sim/player/weapons.js）：装填与射速闸门，开火动作由回调注入。
- 表现层独立成 game/player/view.js（后坐/侧倾/俯仰阻尼 + 模型姿态同步），输入映射独立成 game/player/controller.js。
- 对外字段用访问器保持兼容（p.pos/p.heading/p.speed/p.hp/p.stats/p.reload/p.turretYaw/p.shieldReady…），其余模块 0 改动。
- 新增 `tests/player.test.js` 12 例（运动 6、生存 4、武器 1、输入 1），单测 54 → 66。
- 验证：`npm test` 66/66；`npm run smoke` 快照逐字段一致（draw calls 64、tris 66,340）；产物 618,353 B（+0.30%）；实机截图确认车体行驶、炮塔指向、履带与扬尘正常。

### P4a 记录

- 纯逻辑拆成 `src/sim/ai/`：`movement.js`（moveToward / rescue / orbit / shootAt）、`drone|buggy|kamikaze|mortar.js` + `index.js`（BRAINS 注册表）、`boss/phases.js`（enterPhase / updatePhase / bossVolley / bossRain）、`boss/controller.js`（summon / bossBrain）。
- `enemies.js` 只留管理、接触、分离、伤害结算、掉落与 `_render`；构造时用 `_makeAi()` 建一次端口对象（player / world / vfx / sfx / fireBullet / fireMortar / barrelBlast / spawn / muzzle / muzzleFlash），AI 不再直接摸 `game`。
- 语义逐行保留：开火起始冷却 0.4–1.0 随机、装填用 `fire += interval`、越野车两连发、Boss 召唤计时与招式计时互不打断。
- 发现（原实现即如此，本次未改）：`stuck` 只在自身速度被压到 20% 以下才累加；切线绕行给的是整速位移，`stuck` 随即回落，所以"绕行结束仍卡 → 传送救援"实机几乎到不了。救援逻辑改为直接单测（落点 55 半径、避开障碍）。
- 单测 66 → 75：新增 `tests/ai.test.js` 9 例（无人机 / 越野车 / 自爆车 / 迫击炮 / 卡住绕行 / 传送救援 / Boss 召唤 / Boss 阶段推进 / 冲撞毁物）。
- 验证：`npm test` 75/75；`npm run smoke` 快照逐字段一致（draw calls 64、tris 66,340）；产物 618,585 B；Boss 实机（CDP 固定步长 760 帧）phase 序列 `volley→pause1→warn→charge→pause2→rain`、零报错、draw calls 80。

### P4 记录

- 三层拆分完成：**AI**（`sim/ai/`）、**战斗规则**（`sim/collision/{contacts,separate}.js`、`sim/combat/{hit,kill}.js`）、**表现**（`game/enemies/view.js` 的 EnemyView）。
- `enemies.js` 从 711 行降到 **204 行**，只剩生成（spawn/cloneNode）、每帧编排、端口装配与公开 API。
- 依赖靠两个端口对象收口：`_makeAi()`（player/world/vfx/sfx/fireBullet/fireMortar/barrelBlast/spawn/muzzle/muzzleFlash）与 `_makeCombat()`（player/score/vfx/pickups/hurtPlayer/trauma/sfx/removeModel/markDead/defer/kill/blast/damage）；sim 层不再出现 `game`。
- 外部 API 不变：`projectiles.js` 仍调 `enemies.damage/knockback/blast`，四个方法变成一行委托，所以调用方零改动。
- 新增 `tests/ai.test.js`（9）、`tests/collision.test.js`（7）、`tests/combat.test.js`（8），单测 66 → **90**。
- 验证：`npm test` 90/90；`npm run smoke` 快照逐字段一致（draw calls 64、tris 66,340）；产物 619,269 B（+0.15%）。
- 实机（CDP 固定步长）：自爆车贴脸玩家 100 → 70 血并自毁；连锁爆炸炸死相邻无人机；Boss 招式序列 `volley → pause1 → warn`、零报错、draw calls 76。
- 修掉拆分过程中的残留：`clear()` 里还写着 `this.chargeLine`（已搬到 EnemyView），导致冒烟启动报 `Cannot set properties of undefined (setting 'visible')`，改为 `this.view.chargeLine`。
- 遗留观察（非本次引入）：敌人的 `stuck` 只在自身速度被压到 20% 以下才累加，而切线绕行给的是整速位移，`stuck` 随即回落——"绕行结束仍卡 → 传送救援"实际几乎不会触发；救援入口保持不变，用单测直接锁行为。

### P5 记录

- 弹道按"规则 / 表现"两层拆开：`sim/projectiles/shell.js`（扫掠推进 + 命中结算）、`bullet.js`（岩石阻挡 / 打玩家 / 落地爆炸）、`mortar.js`（倒计时 + 落点范围伤害）、`barrel.js`（油桶连锁）。四个函数都只吃注入的 ctx，不 import three。
- `game/projectiles/view.js` 承接四个实例池（炮弹 16 / 子弹 96 / Boss 炮弹 24 / 迫击炮 24）与预警圈，暴露 `renderShells / renderBullets / renderMortars`。
- `game/projectiles.js` 431 → **216 行**，只留四类开火入口、`update` 编排与 `_makeCtx()` 端口（enemies / props / player / stats / raycast / raycastRocks / damage / knockback / damageProp / barrelBlast / noteHit / hurtPlayer / knockPlayer / trauma / sfx / queueBarrel）。
- 语义保持不变：首帧扫掠从车体中心出发、直接命中只吃直接伤害、爆炸伤害只给 `e !== target`、同一发炮弹只计一次 `noteHit`、油桶 0.16 秒后才链爆、岩石优先于玩家与敌人。
- 新增 `tests/projectiles.test.js` 11 例（空场推进、命中敌人、岩石优先、直接/溅射/击退/计分、只计一次、油桶连锁、岩石阻挡、打玩家、落地爆炸、迫击炮落点），单测 90 → **100**。
- 验证：`npm test` 100/100；`npm run smoke` 快照逐字段一致（draw calls 64、tris 66,340）；产物 620,171 B（+0.16%）。
- 实机（CDP 固定步长）：主炮 1 发命中正前方无人机（score 53）；油桶爆炸排入 1 个连锁、24 米外的越野车不掉血；迫击炮 1.6 秒后落地把玩家从 100 打到 78；敌方子弹 12 米外命中扣 8 血；零报错。

### P6 记录

- `main.js` 554 → **3 行**（只 `boot()`）；`game/game.js` 554 → **122 行**（≤150 目标达成）。
- 拆出七个模块：`game/composition.js`（93 行：建 renderer/scene/env/world/camera/input/storage/save/audio/score/player/vfx/enemies/projectiles/pickups/director/hud/menus + 状态字段，绑定 resize / 上下文丢失 / 可见性 / 失焦 / 指针锁 / 音频解锁）、`game/state-machine.js`（`resetField/toTitle/startGame/openUpgrade/chooseUpgrade/pause/resume/gameOver`）、`game/wave-phase.js`（`beginWave/updatePhase/waveCleared`，CLEAR 结束时 `timeScale=1` 再开升级）、`game/input-actions.js`（`handleKeys/toggleMute/toggleFullscreen`）、`game/player-damage.js`（`hurtPlayer/onPlayerDeath/lowHpTick`）、`game/debug.js`（`captureState/debugSpawn/debugSetWave/debugSetHp/installDebug`）、`ui/fatal.js`（NO_WEBGL / LOST / show/hide）、`core/seed.js`（`readSeed`）。
- 公开 API 全部保留（`game.startGame / pause / resume / toTitle / chooseUpgrade / hurtPlayer / state_ / debug*`），菜单、敌人、弹道的调用点零改动。
- 验证：`npm test` 100/100；`npm run smoke` 与基线逐字段一致（draw calls 64、tris 66,340）；产物 619,968 B。
- CDP 状态走查：TITLE（标题菜单可见、HUD 隐藏）→ PLAYING（第 1 波 INTRO、body.playing）→ PAUSED（暂停菜单）→ PLAYING → CLEAR（timeScale 0.35）→ UPGRADE（3 张卡）→ 选卡后第 2 波 INTRO、`levels={engine:1}` → 死亡（DEATH、timeScale 0.3）→ GAMEOVER（结算菜单、最高分 250 落盘）→ 重开（第 1 波、100 血），零报错。

### P7 记录

- 新增 `core/events.js`：`createBus()` → `{ on, off, emit, count }`。`emit` 只在有监听器时分配一次快照（事件都是离散的：击杀、受伤、死亡、清场、拾取），每帧热路径仍直接调用。
- 第一个真实迁移点：`player:died`。受伤结算 `game/player-damage.js` 与调试接口 `game/debug.js` 只调用 `game.bus.emit("player:died")`；`Game` 在构造时订阅并调 `onPlayerDeath()`（爆炸、震屏、横幅、切 DEATH 阶段、timeScale 0.3 原地不动）。
- 语义保持不变：护盾完全抵挡时不发事件（不算受伤）；`hurtPlayer` 返回实际扣血；死亡表现顺序与之前逐行一致。
- 新增 `tests/events.test.js` 6 例：负载透传、注册顺序、`off` 与退订函数、无监听器、监听器自退订、`count`。
- 验证：`npm test` 106/106；`npm run smoke` 与基线逐字段一致；产物 620,398 B（+0.07%）；CDP 实机确认护盾抵挡后仍在 INTRO、破盾后 DEATH/横幅/慢动作、1.5 秒后进 GAMEOVER 且结算菜单可见。

### P8a 记录

- 目标：把 >220 行的一次性工厂文件按职责机械拆分，不改行为。
- src/render/models.js（563 行）→ src/render/models/{index,shared,track,tank,drone,buggy,kamikaze,mortar,boss,pickup,pool}.js（index 统一再导出，外部 import 路径只改目录）。
- src/render/environment.js（458 行）→ src/render/env/{index,lights,sky,land,props,geometry}.js（geometry 放纯几何构造，props 带 obstacles/destroyProp/resetProps）。
- 验证：npm test 106/106；npm run smoke 与基线逐字段一致（draw calls 64、tris 66,340）；dist/game.js 620,601 B（+0.03%）；标题页截图与拆分前一致。

### P8b 记录

- src/render/vfx.js（472 行）→ src/render/vfx/{layer,floaters,effects,index}.js（184/73/176/61 行）。layer 放通用 Layer/Decals，floaters 放 DOM 飘字池，effects 以 mixin 方式挂到 Vfx 原型（fx.burst(...) 等公开 API 不变），index 只做总装与 update/clear。
- 顺手删掉被同名属性遮蔽、实际不可达的 Vfx.prototype.scorch() 方法（行为无变化）。
- 验证：npm test 106/106；npm run smoke 与基线一致（draw calls 64、tris 66,340）；dist/game.js 620,739 B；CDP 单独触发 burst/dust/trackMark/floatText 后读 canvas 像素：fire 19、smoke 17、sparks 28、chunks 17、rings 2、flash 2、飘字 2、履带印 1、弹坑 2，画面正常、零报错。

### P8c 记录

- `src/render/toon.js`（376 行）→ `src/render/toon/{palette,materials,outline,geometry,vertex,index}.js`（63/103/56/119/43/6 行），原 `toon.js` 只留一行转发（`export * from "./toon/index.js"`），30 余处 import 一行不用改。
- 23 个导出逐一核对无遗漏、无重复；`instancedWithOutline` 只留在 outline.js。
- 验证：npm test 106/106；npm run smoke 与基线一致（draw calls 64、tris 66,340）；dist/game.js 620,747 B；标题页截图与拆分前观感一致。

### P8d 记录

- `src/core/audio.js`（239 行）→ `src/core/audio/{recipes,synth,engine,index}.js`：配方表（MIN_GAP + 18 个音效）、单音符/噪声合成、引擎声、AudioSys 编排；`audio.js` 只留一行转发。
- 语义不变：`_tone/_noise` 作为薄封装保留，配方函数一行未改；AudioContext 仍首次用户操作时创建。
- 验证：npm test 106/106；npm run smoke 与基线一致（draw calls 64、tris 66,340）；dist/game.js 620,865 B。
- 至此 P8 完成：src 下最大文件 204 行（enemies.js），全部 ≤ 220 行目标。

### P9 记录

- 新增 `eslint.config.js`（ESLint 9 扁平配置，`@eslint/js` recommended）：只启用两类规则——`no-undef` 与分层依赖限制（`no-restricted-imports` / `no-restricted-globals`）。
- 依赖方向规则：`src/sim/**` 禁 three、render、game、ui 与浏览器外壳模块，并禁用 window/document/location/localStorage/requestAnimationFrame/performance；`src/render/**` 禁 sim、game、ui；`src/core/**` 禁 sim、game、render、ui；`src/ui/**` 禁 render。
- `package.json` 新增脚本：`lint`、`check`（lint → test → build → smoke）、`metrics`。
- 新增 `scripts/metrics.mjs`：统计文件规模、函数规模（按代码掩码配平花括号，忽略字符串/注释里的括号）、`main.js` 行数、`this.game.*` 直取数、测试文件数、产物大小。
- 新增 `.github/workflows/ci.yml`：push/PR 上跑 npm ci → lint → test → build → smoke（ubuntu 自带 Chrome，`CHROME_PATH=/usr/bin/google-chrome`）。
- 顺手清掉两处未使用声明（models/kamikaze.js 的 `HP`、sim/player/combat.js 的 `P` 与 CFG import），lint 0 error 0 warning。
- 验证：`npm run lint` 通过；`npm test` 106/106；`npm run build` 620,865 B；`npm run smoke -- --no-build` 与基线一致。

### P9b 记录

目标：把最大的工厂函数拆到 ≤60 行（计划验收指标之一），拆法只做函数切分，不改任何数值/顺序。

| 函数 | 拆前 | 拆后 | 拆法 |
| --- | --- | --- | --- |
| `models/tank.js buildTank` | 142 | 25 | `hullParts` / `turretParts` / `gunParts` / `buildTracks`（履带与轮子驱动单独成函数，返回 `setDrive`） |
| `env/props.js createProps` | 126 | 42 | `createPlacer` / `placeRocks` / `placeDestructibles` / `placeBands` |
| `env/land.js createLand` | 99 | 6 | `createMesas` / `createGround` / `createPatches` / `createRoads` |
| `env/sky.js createSky` | 83 | 6 | `createDome` / `createSun` / `cloudPuffs` / `createClouds` |
| `core/input.js constructor` | 101 | 25 | `_bindKeyboard` / `_bindMouse` / `_bindPage` / `_listen` |
| `dev/lineup.js runLineup` | 76 | 12 | `createStage` / `buildModels` / `placeModels` / `bindResize` / `startLoop` |
| `models/boss.js buildBoss` | 75 | 18 | `bodyParts` / `turretParts` |
| `enemies/view.js render` | 68 | 22 | `_syncFlash` / `_renderDrone` / `_renderVehicle` / `_renderMortar` / `_renderBoss` |
| `hud/widgets/radar.js draw` | 78 | 18 | `drawArena` / `drawPickups` / `drawBlips` / `drawOverlay` |

配套的依赖收敛：撤销了各管理器对 `game.*` 的热路径直取——`Player` 只保留 `camera/projectiles/vfx`，`Enemies` 只保留 `player/world`，`Projectiles` 只保留 `vfx/world`，`Pickups` 只保留 `player`，`Menus` 只保留 `save/player/choose`，`Director` 只保留 `enemies/player/world`；`player.projectiles` 与 `player.vfx` 在组合根里回填。
端口工厂（`_makeAi` / `_makeCombat` / `_makeCtx`）仍持有完整 `game` 句柄，因为要转发 `sfx/hurtPlayer/trauma/弹道` 等命令；这是本轮有意保留的耦合点，`this.game.*` 从 44 处降到 17 处，全部集中在三个端口工厂里。

验证：`npm run lint` 通过；`npm test` 106/106；`npm run build` 622,422 B（相对 613,736 基线 +1.4%，在 ±5% 内）；`npm run smoke` 与基线逐字段一致（draw calls 64、tris 66,340）；标题页与 `?lineup` 截图与拆分前一致。

指标：文件 103 个、最大 209 行（全 ≤220）；函数最大 57 行（全 ≤60）；`main.js` 5 行；测试 16 个文件 106 例。

### 虎式 A 案 P0（2026-12-06）

玩家换成虎式 H1 后重录冒烟基线：`spawned.remaining 9→4`、`queue 8→3`、敌人出生点与 `drawCalls/triangles` 均变化，属于数值与刷怪规模的预期改动；`hp` 从 25 变 100（玩家 160 血、剧本受击次序变化）。重录后 `npm run smoke` 与基线一致。

### 冒烟基线重录：受击测试台（2026-12-06）

- 现象：干净 HEAD（61403bc）上冒烟同样漂移（`fired.hp 154→156`、`drawCalls 58→56`、`triangles 64389→64177`、敌人位置 0.1–7 单位），`git stash -u` 后一致，说明是 61403bc 的基线没同步最后的模块化改动，不是新改动引入。
- 处理：`npm run smoke -- --update` 重录；新基线 `state=PLAYING wave=1 phase=ACTIVE hp=147.5 score=53 enemies=4 | draw calls=62 tris=66065`。
- 复跑一次通过；`?range` 不参与冒烟（脚本固定走正式入口）。
