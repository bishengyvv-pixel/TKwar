# 《沙海炮火》实现计划

> **执行方式：** 本计划在当前会话内联执行，每完成一个任务勾选对应步骤。
> **关于提交：** 当前目录不是 git 仓库，用户未要求启用 git，因此不包含 git 提交步骤；若之后启用 git，建议每个任务提交一次。
> **关于代码：** 纯逻辑任务给出完整测试代码与精确接口；渲染与玩法任务给出精确接口、关键算法与验收方法，不逐字贴出全部实现代码。
> **规格依据：** `docs/superpowers/specs/2026-12-04-toon-tank-shooter-design.md`（下称“规格”）。数值以规格为准，机制不得偏离。

**Goal:** 做出《沙海炮火》——一个描边赛璐璐风格的第三人称无尽波次坦克射击网页游戏，打包后双击 `dist/index.html` 即可离线游玩。

**Architecture:** Three.js r160 + 原生 ES 模块。纯逻辑（波次、升级、计分、伤害、碰撞、存档）不依赖 Three.js，用 node:test 做 TDD；渲染与玩法模块通过一个共享的 `Game` 上下文对象协作；界面用 DOM + CSS；esbuild 把全部代码打成单个 IIFE 脚本。

**Tech Stack:** three@0.160.0、esbuild、node:test（Node 24 内置）、DOM + CSS、WebAudio。

---

## 里程碑 0：工程骨架

### Task 1：工程初始化与构建链路

**Files:**
- Create: `package.json`
- Create: `scripts/build.mjs`
- Create: `scripts/dev.mjs`
- Create: `index.html`
- Create: `src/main.js`
- Create: `.gitignore`

- [ ] **Step 1：写 package.json**

```json
{
  "name": "sandsea-artillery",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "node scripts/build.mjs",
    "dev": "node scripts/dev.mjs",
    "test": "node --test \"tests/**/*.test.js\""
  },
  "dependencies": { "three": "0.160.0" },
  "devDependencies": { "esbuild": "^0.24.0" }
}
```

- [ ] **Step 2：安装依赖**

Run: `npm install`
Expected: 安装 three@0.160.0 与 esbuild，无报错。

- [ ] **Step 3：写构建脚本 scripts/build.mjs**

- esbuild 打包 `src/main.js` → `dist/game.js`（`bundle: true`、`format: "iife"`、`minify: true`、`target: "es2020"`）。
- 复制 `index.html` → `dist/index.html`。
- `index.html` 末尾用普通 `<script src="game.js"></script>` 引用，不得用 `type="module"`，不得有任何 http(s) 外链。

- [ ] **Step 4：写开发脚本 scripts/dev.mjs**

- 先执行一次构建，再 `esbuild` 的 `serve({ servedir: "dist", port: 5173 })` 加 `watch()`。

- [ ] **Step 5：写 index.html 骨架与最小 src/main.js**

- `index.html`：`<canvas id="game">`、全屏样式、末尾脚本引用。
- `src/main.js`：创建 WebGLRenderer、场景、相机，渲染一个带阴影的方块。

- [ ] **Step 6：构建并静态检查**

Run: `npm run build`
Expected: 生成 `dist/index.html` 与 `dist/game.js`；`dist/index.html` 不含 `type="module"` 与 `http`。

- [ ] **Step 7：WebGL 不可用时的提示**

- `index.html` 预置隐藏的提示面板；`main.js` 在创建渲染器前检测 WebGL，不可用时显示提示且不启动游戏。

- [ ] **Step 8：浏览器冒烟**

Run: `npm run dev`，用内置浏览器打开 `http://localhost:5173/`
Expected: 方块渲染，控制台无报错。

## 里程碑 1：纯逻辑核心（TDD）

### Task 2：随机数与数学/碰撞工具

**Files:**
- Create: `src/core/rng.js`
- Create: `src/core/math.js`
- Test: `tests/rng.test.js`
- Test: `tests/math.test.js`

接口：
- `makeRng(seed)` → `{ next(), range(lo, hi), int(lo, hi), pick(arr), shuffle(arr) }`（mulberry32）。
- `clamp(v, lo, hi)`、`lerp(a, b, t)`、`damp(a, b, lambda, dt)`。
- `angleDelta(from, to)`：最短有符号弧差，范围 (−π, π]。
- `rotateToward(current, target, maxStep)`：不超过 maxStep，结果归一化到 [−π, π)。
- `segmentCircleHit(ax, az, bx, bz, cx, cz, r)`：线段与圆是否相交（扫掠判定）。
- `resolveCircles(pos, r, circles)`：把 pos 推出所有圆（两遍迭代），原地修改。
- `clampToArena(pos, r, arenaR)`：夹到场地内。

- [ ] **Step 1：写失败测试**

`tests/rng.test.js`：

```js
import test from "node:test";
import assert from "node:assert/strict";
import { makeRng } from "../src/core/rng.js";

test("同种子产生相同序列", () => {
  const a = makeRng(42), b = makeRng(42);
  const seqA = [a.next(), a.next(), a.next()];
  const seqB = [b.next(), b.next(), b.next()];
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, [makeRng(7).next(), makeRng(7).next(), makeRng(7).next()]);
});

test("range 与 int 落在边界内", () => {
  const r = makeRng(1);
  for (let i = 0; i < 200; i++) {
    const v = r.range(5, 9);
    assert.ok(v >= 5 && v < 9);
    const k = r.int(0, 3);
    assert.ok(Number.isInteger(k) && k >= 0 && k <= 3);
  }
});

test("shuffle 不改变元素集合", () => {
  const out = makeRng(3).shuffle([1, 2, 3, 4, 5]);
  assert.deepEqual(out.slice().sort(), [1, 2, 3, 4, 5]);
});
```

`tests/math.test.js`：

```js
import test from "node:test";
import assert from "node:assert/strict";
import { angleDelta, rotateToward, segmentCircleHit, resolveCircles, clampToArena } from "../src/core/math.js";

test("angleDelta 走最短弧", () => {
  assert.ok(Math.abs(angleDelta(0.1, 6.2) - (-0.18318530717958623)) < 1e-9);
  assert.ok(Math.abs(angleDelta(6.2, 0.1) - 0.18318530717958623) < 1e-9);
});

test("rotateToward 不越过目标", () => {
  assert.equal(rotateToward(0, 1, 0.2), 0.2);
  assert.equal(rotateToward(0, 1, 2), 1);
  assert.ok(Math.abs(rotateToward(6.2, 0.1, 0.05) - (6.25 - Math.PI * 2)) < 1e-9);
});

test("segmentCircleHit：扫掠能命中被一步跨过的小圆", () => {
  assert.equal(segmentCircleHit(0, 0, 2.83, 0, 1.415, 0, 1.2), true);
  assert.equal(segmentCircleHit(0, 0, 2.83, 0, 1.415, 3, 1.2), false);
  assert.equal(segmentCircleHit(-5, 0, -4, 0, 0, 0, 1), false);
});

test("resolveCircles 把圆推出障碍", () => {
  const pos = { x: 0.5, z: 0 };
  resolveCircles(pos, 1, [{ x: 0, z: 0, r: 2 }]);
  assert.ok(Math.abs(Math.hypot(pos.x, pos.z) - 3) < 1e-6);
});

test("clampToArena 夹在场地内", () => {
  const pos = { x: 100, z: 0 };
  clampToArena(pos, 1.7, 95);
  assert.ok(Math.abs(pos.x - 93.3) < 1e-6);
});
```

- [ ] **Step 2：运行测试确认失败**

Run: `npm test`
Expected: FAIL（找不到模块）。

- [ ] **Step 3：实现 rng.js 与 math.js**

- [ ] **Step 4：运行测试确认通过**

Run: `npm test`
Expected: PASS。

### Task 3：配置与伤害公式

**Files:**
- Create: `src/config.js`
- Create: `src/game/damage.js`
- Test: `tests/damage.test.js`

- [ ] **Step 1：写 src/config.js**

- `CFG` 收录规格里的全部数值：玩家（maxHp、速度、转向、炮塔转速、半径）、主炮、机枪、敌人表（drone / buggy / kamikaze / mortar / boss 的 hp、speed、radius、score、cost、行为参数）、导演（budgetBase 6、budgetPerWave 3.2、同屏与间隔公式参数）、升级表、掉落、得分、场地（arenaRadius 95、spawnRadius 90、道具数量与碰撞半径）、相机、渲染（描边线宽、阴影参数）。

- [ ] **Step 2：写失败测试 tests/damage.test.js**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { splashDamage, enemyScale } from "../src/game/damage.js";

test("爆炸伤害中心为满值、边缘 30%、圈外为 0", () => {
  assert.equal(splashDamage(40, 0, 4.5), 40);
  assert.ok(Math.abs(splashDamage(40, 4.5, 4.5) - 12) < 1e-9);
  assert.equal(splashDamage(40, 4.6, 4.5), 0);
});

test("敌人倍率随波数增长", () => {
  assert.deepEqual(enemyScale(1), { hp: 1, dmg: 1 });
  assert.ok(Math.abs(enemyScale(5).hp - 1.56) < 1e-9);
  assert.ok(Math.abs(enemyScale(5).dmg - 1.24) < 1e-9);
});
```

- [ ] **Step 3：运行测试确认失败**

Run: `npm test`
Expected: FAIL。

- [ ] **Step 4：实现 damage.js**

- `splashDamage(base, dist, radius)`：`dist >= radius` 返回 0；否则 `base × (1 − 0.7 × dist / radius)`。
- `enemyScale(wave)`：`{ hp: 1 + 0.14 × (wave − 1), dmg: 1 + 0.06 × (wave − 1) }`。

- [ ] **Step 5：运行测试确认通过**

Run: `npm test`
Expected: PASS。

### Task 4：得分与连击

**Files:**
- Create: `src/game/score.js`
- Test: `tests/score.test.js`

- [ ] **Step 1：写失败测试 tests/score.test.js**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { Score } from "../src/game/score.js";

test("击杀按连击倍率计分（本次击杀计入连击）", () => {
  const s = new Score();
  s.addKill(100);
  assert.equal(s.combo, 1);
  assert.equal(s.value, 105);
  s.addKill(100);
  assert.equal(s.value, 215);
});

test("连击倍率上限 ×3", () => {
  const s = new Score();
  for (let i = 0; i < 60; i++) s.addKill(10);
  assert.equal(s.multiplier, 3);
});

test("3.5 秒不击杀连击归零", () => {
  const s = new Score();
  s.addKill(50);
  s.update(3.4);
  assert.equal(s.combo, 1);
  s.update(0.2);
  assert.equal(s.combo, 0);
  s.addKill(50);
  s.update(1);
  s.addKill(50);
  assert.equal(s.combo, 2);
});

test("清波奖励与无伤奖励", () => {
  const s = new Score();
  s.addWaveClear(3, false);
  assert.equal(s.value, 300);
  s.addWaveClear(4, true);
  assert.equal(s.value, 300 + 400 + 600);
});

test("命中率", () => {
  const s = new Score();
  s.noteShot(); s.noteShot(); s.noteHit();
  assert.equal(s.accuracy, 0.5);
  assert.equal(new Score().accuracy, 0);
});
```

- [ ] **Step 2：运行测试确认失败**

Run: `npm test`
Expected: FAIL。

- [ ] **Step 3：实现 score.js**

- `Score` 类：`value`、`combo`、`comboTimer`、`maxCombo`、`kills`、`shots`、`hits`、`waveDamaged`、`time`。
- `get multiplier()`：`1 + min(combo, 40) × 0.05`。
- `addKill(points)`：combo += 1，重置计时，value += round(points × multiplier)，kills += 1。
- `addWaveClear(wave, flawless)`：`100 × wave`，无伤再加 `150 × wave`。
- `noteShot()`、`noteHit()`、`noteDamage()`、`resetWaveFlags()`、`update(dt)`（计时归零）。
- `get accuracy()`：shots 为 0 时返回 0。

- [ ] **Step 4：运行测试确认通过**

Run: `npm test`
Expected: PASS。

### Task 5：升级系统

**Files:**
- Create: `src/game/upgrades.js`
- Test: `tests/upgrades.test.js`

- [ ] **Step 1：写失败测试 tests/upgrades.test.js**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { UPGRADES, makePlayerStats, rollChoices, applyUpgrade } from "../src/game/upgrades.js";
import { makeRng } from "../src/core/rng.js";

test("候选互不相同且未满级", () => {
  const levels = Object.fromEntries(UPGRADES.map((u) => [u.id, 0]));
  const ids = rollChoices(levels, makeRng(5));
  assert.equal(ids.length, 3);
  assert.equal(new Set(ids).size, 3);
  for (const id of ids) assert.ok(levels[id] < UPGRADES.find((u) => u.id === id).max);
});

test("全部满级时给紧急维修", () => {
  const levels = Object.fromEntries(UPGRADES.map((u) => [u.id, u.max]));
  assert.deepEqual(rollChoices(levels, makeRng(5)), ["emergency"]);
});

test("快速装填逐级叠乘", () => {
  const p = { hp: 100, stats: makePlayerStats(), levels: {} };
  for (let i = 0; i < 5; i++) applyUpgrade(p, "loader");
  assert.ok(Math.abs(p.stats.reload - 1.4 * Math.pow(0.85, 5)) < 1e-9);
});

test("复合装甲提高上限并修复", () => {
  const p = { hp: 50, stats: makePlayerStats(), levels: {} };
  applyUpgrade(p, "armor");
  assert.equal(p.stats.maxHp, 125);
  assert.equal(p.hp, 75);
});

test("护盾、连锁爆炸与战地回收数值表", () => {
  const p = { hp: 100, stats: makePlayerStats(), levels: {} };
  applyUpgrade(p, "shield");
  assert.equal(p.stats.shieldCooldown, 14);
  for (let i = 0; i < 3; i++) applyUpgrade(p, "chain");
  assert.deepEqual([p.stats.chainDamage, p.stats.chainRadius], [45, 6]);
  for (let i = 0; i < 2; i++) applyUpgrade(p, "scavenger");
  assert.equal(p.stats.killHeal, 2);
});

test("已满级的升级不能再应用", () => {
  const p = { hp: 100, stats: makePlayerStats(), levels: {} };
  for (let i = 0; i < 5; i++) applyUpgrade(p, "armor");
  applyUpgrade(p, "armor");
  assert.equal(p.stats.maxHp, 225);
});
```

- [ ] **Step 2：运行测试确认失败**

Run: `npm test`
Expected: FAIL。

- [ ] **Step 3：实现 upgrades.js**

- `UPGRADES`：规格 §7 的 12 项，每项 `{ id, name, max, describe(level), apply(player) }`。
- `makePlayerStats()`：从 CFG 基础值生成 `stats`（maxHp、reload、directDamage、splashDamage、splashRadius、mgDamage、mgRate、speedMul、turnMul、repairMul、pickupMul、traverseMul、shieldLevel、shieldCooldown、chainLevel、chainDamage、chainRadius、scavengerLevel、killHeal）。
- `rollChoices(levels, rng, count = 3)`：从未满级项中抽 3 个不同 id；一个都没有时返回 `["emergency"]`。
- `applyUpgrade(player, id)`：`player = { hp, stats, levels }`；id 为 `emergency` 时回复 40（不超过 maxHp）；已满级时不生效。

- [ ] **Step 4：运行测试确认通过**

Run: `npm test`
Expected: PASS。

### Task 6：波次导演（纯逻辑）

**Files:**
- Create: `src/game/director.js`
- Test: `tests/director.test.js`

- [ ] **Step 1：写失败测试 tests/director.test.js**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { waveSpec, concurrentCap, spawnInterval, spawnPoint } from "../src/game/director.js";
import { makeRng } from "../src/core/rng.js";
import { CFG } from "../src/config.js";

test("同种子同结果", () => {
  assert.deepEqual(waveSpec(7, makeRng(11)), waveSpec(7, makeRng(11)));
});

test("第 1 波只有无人机且不超过预算", () => {
  const spec = waveSpec(1, makeRng(2));
  assert.ok(spec.queue.length > 0);
  assert.ok(spec.queue.every((t) => t === "drone"));
  const cost = spec.queue.reduce((s, t) => s + CFG.enemies[t].cost, 0);
  assert.ok(cost <= CFG.director.budgetBase + CFG.director.budgetPerWave);
});

test("解锁顺序", () => {
  assert.ok(!waveSpec(1, makeRng(1)).queue.includes("buggy"));
  assert.ok(waveSpec(20, makeRng(1)).queue.some((t) => t !== "drone"));
});

test("每 5 波一个 Boss", () => {
  const spec = waveSpec(5, makeRng(3));
  assert.equal(spec.bossTier, 1);
  assert.equal(spec.queue.filter((t) => t === "boss").length, 1);
  assert.equal(waveSpec(10, makeRng(3)).bossTier, 2);
  assert.equal(waveSpec(6, makeRng(3)).bossTier, null);
});

test("同屏上限与刷怪间隔", () => {
  assert.equal(concurrentCap(1), 7);
  assert.equal(concurrentCap(100), 26);
  assert.ok(Math.abs(spawnInterval(1) - 1.34) < 1e-9);
  assert.equal(spawnInterval(100), 0.35);
});

test("出生点满足距离、场地范围与障碍约束", () => {
  const obstacles = [{ x: 60, z: 0, r: 6 }];
  for (let i = 0; i < 50; i++) {
    const p = spawnPoint({ x: 0, z: 0 }, makeRng(100 + i), obstacles);
    assert.equal(p.fallback, false);
    const d = Math.hypot(p.x, p.z);
    assert.ok(d >= 48 - 1e-6 && d <= 62 + 1e-6);
    assert.ok(Math.hypot(p.x - 60, p.z) > 6 + 2);
  }
});

test("12 次失败后走兜底", () => {
  const p = spawnPoint({ x: 0, z: 0 }, { range: (lo) => lo }, [{ x: 48, z: 0, r: 6 }]);
  assert.equal(p.fallback, true);
  assert.ok(Math.hypot(p.x, p.z) <= 90 + 1e-6);
});
```

- [ ] **Step 2：运行测试确认失败**

Run: `npm test`
Expected: FAIL。

- [ ] **Step 3：实现 director.js 的纯函数**

- `waveSpec(n, rng)` → `{ wave, bossTier, queue }`：
  - `n % 5 === 0`：`bossTier = n / 5`，queue = `["boss", ...护卫]`，护卫预算为 `(6 + 3.2n) / 2`，只含无人机与突袭车。
  - 否则：预算 `6 + 3.2n`，在已解锁类型里按权重随机抽取（权重：drone 1.0；buggy 0.8，第 2 波起；kamikaze 0.5 + 0.03n，第 3 波起；mortar 0.35，第 4 波起），成本不超过剩余预算；至少 1 个敌人；queue 顺序即刷出顺序。
- `concurrentCap(n)`：`Math.floor(Math.min(6 + 1.6n, 26))`。
- `spawnInterval(n)`：`Math.max(0.35, 1.4 − 0.06n)`。
- `spawnPoint(player, rng, obstacles)`：角度 `rng.range(0, 2π)`、距离 `rng.range(48, 62)`，夹到半径 90 内；与任何障碍的距离须大于 `障碍半径 + 2`，否则重试；12 次失败则用最后一个候选点夹到半径 90 内并返回 `{ x, z, fallback: true }`。

- [ ] **Step 4：运行测试确认通过**

Run: `npm test`
Expected: PASS。

### Task 7：本地存档

**Files:**
- Create: `src/game/storage.js`
- Test: `tests/storage.test.js`

- [ ] **Step 1：写失败测试 tests/storage.test.js**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { loadSave, writeSave } from "../src/game/storage.js";

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test("读写往返", () => {
  const s = memStorage();
  writeSave(s, { highScore: 1234, bestWave: 9, muted: true });
  assert.deepEqual(loadSave(s), { highScore: 1234, bestWave: 9, muted: true });
});

test("空存档与损坏存档返回默认值", () => {
  assert.deepEqual(loadSave(memStorage()), { highScore: 0, bestWave: 0, muted: false });
  const s = memStorage();
  s.setItem("sandsea-save", "{bad json");
  assert.deepEqual(loadSave(s), { highScore: 0, bestWave: 0, muted: false });
});

test("存储抛错时回退默认值且不抛出", () => {
  const broken = {
    getItem() { throw new Error("denied"); },
    setItem() { throw new Error("denied"); }
  };
  assert.deepEqual(loadSave(broken), { highScore: 0, bestWave: 0, muted: false });
  assert.doesNotThrow(() => writeSave(broken, { highScore: 1, bestWave: 1, muted: false }));
});
```

- [ ] **Step 2：运行测试确认失败**

Run: `npm test`
Expected: FAIL。

- [ ] **Step 3：实现 storage.js**

- 键名 `sandsea-save`；`loadSave(storage)` 用 try/catch 读并校验字段类型，失败返回默认值 `{ highScore: 0, bestWave: 0, muted: false }`；`writeSave(storage, data)` 用 try/catch 写。

- [ ] **Step 4：运行测试确认通过**

Run: `npm test`
Expected: PASS。

## 里程碑 2：渲染基础

### Task 8：卡通材质与描边

**Files:**
- Create: `src/render/toon.js`
- Modify: `src/main.js`

- [ ] **Step 1：实现 toon.js**

- `getGradientMap()`：3 段 DataTexture（40 / 150 / 255，RedFormat，NearestFilter）。
- `toonMat(hex)`：带缓存的 `MeshToonMaterial`。
- `inkMat()`：黑色 `MeshBasicMaterial`，`side: BackSide`。
- `addOutline(mesh, thickness = 0.06, mul = 1)`：按几何包围盒逐轴放大的背面外壳子网格；带 `userData.noOutline` 的网格跳过。
- `outlineMatrix(geometry, thickness, baseMatrix, target)`：实例化描边用矩阵。
- `PALETTE`：全局配色表（地面、岩石、坦克、敌人、Boss、掉落、特效）。

- [ ] **Step 2：搭测试场景并截图验收**

- `main.js` 临时场景：方块、球、圆柱各一，带描边、平行光硬阴影、偏紫环境光。
- Run: `npm run dev`，内置浏览器截图。
- Expected: 三段色阶、均匀描边、硬边投影；控制台无报错。

### Task 9：环境（天空、远景、地面、道具）

**Files:**
- Create: `src/render/environment.js`
- Modify: `src/main.js`

- [ ] **Step 1：实现 environment.js**

- `buildEnvironment(scene)` → `{ obstacles, update(dt, t), destroyProp(obstacle), resetProps(), setShadowCenter(pos) }`。
- 天空：渐变球（ShaderMaterial，BackSide）、太阳圆盘、三层云（缓慢漂移）。
- 远景：三圈台地，颜色逐圈变淡偏蓝紫；线性雾与地平线同色。
- 地面：半径约 110 的圆盘、随机深浅色块、环形道路、十字道路与虚线。
- 道具：岩石 14（半径 2–5）、仙人掌 18（0.6）、木箱 8（1.0）、油桶 10（0.7）；位置用固定种子生成，避开道路与中心出生区；各用一个 `InstancedMesh` 加一个描边 `InstancedMesh`。
- `obstacles`：`{ kind, index, x, z, r, alive, indestructible }` 数组；`destroyProp` 把实例缩放为 0 并标记 `alive = false`；`resetProps()` 恢复油桶与木箱。

- [ ] **Step 2：截图验收**

- Expected: 远景三圈层次可辨、雾效自然、道具描边正常、阴影覆盖道具。

### Task 10：程序化模型

**Files:**
- Create: `src/render/models.js`
- Modify: `src/main.js`

- [ ] **Step 1：实现 models.js**

- `buildTank()` → `{ root, hull, turret, gun, muzzle }`：履带、负重轮、车体、炮塔、炮管与炮口制退器、舱盖、天线、尾灯、侧裙。
- `buildDrone()`、`buildBuggy()`、`buildKamikaze()`、`buildMortar()`、`buildBoss()`、`buildPickup()` → `{ root, parts }`。
- 每个模型记录 `userData.radius` 与 `userData.height` 供碰撞与特效使用。

- [ ] **Step 2：截图验收**

- 在测试场景把六个模型排成一排截图，检查造型、配色、描边与比例；不满意就调整。

### Task 11：输入、相机、场地碰撞与坦克驾驶

**Files:**
- Create: `src/core/input.js`
- Create: `src/render/camera.js`
- Create: `src/game/world.js`
- Create: `src/game/player.js`
- Modify: `src/main.js`

- [ ] **Step 1：实现 input.js**

- `Input`：`down(code)`、`pressed(code)`（边沿触发）、`mouse { x, y, left, right }`、`endFrame()`、`dispose()`；阻止右键菜单；窗口失焦时清空按键。

- [ ] **Step 2：实现 camera.js**

- `ChaseCamera`：`update(dt, player)`、`addTrauma(n)`、`shake()`、`screenToPlane(ndcX, ndcY, planeY, out)`。
- 机位：车体后 13、上 7.5，看向车体前方 6 单位处；位置与朝向用 `damp` 平滑。

- [ ] **Step 3：实现 world.js**

- `World`：`obstacles`、`resolve(pos, r)`（与障碍分离并夹到场地内）、`segmentBlocked(ax, az, bx, bz)`（岩石或存活道具阻挡）、`segmentHitProp(...)`（返回被射线碰到的道具）、`damageProp(obstacle)`、`resetProps()`。

- [ ] **Step 4：实现 player.js**

- `Player`：`stats`、`hp`、`levels`、`pos {x, z}`、`heading`、`turretYaw`、`update(dt, input, world)`、`aimAt(point)`、`takeDamage(n)`、`heal(n)`、`reset()`。
- 车体：W/S 油门、A/D 转向；加速度 14、制动 22；高速时转向降到 70%。
- 炮塔：朝瞄准点按 `stats.traverseMul × 2.4` 弧度/秒转动；瞄准点为光标射线与 y=1.2 平面的交点。

- [ ] **Step 5：脚本验收**

- 浏览器脚本：按住 W 2 秒 → 位置前移；按住 A 1 秒 → 朝向改变；移动鼠标 → 炮塔朝向跟随。
- Expected: 三项都成立，截图显示追尾视角，控制台无报错。

### Task 12：特效系统

**Files:**
- Create: `src/render/vfx.js`
- Modify: `src/main.js`

- [ ] **Step 1：实现 vfx.js**

- 粒子池（`InstancedMesh`，带实例颜色）：烟尘球、火花、冲击波环、碎片，每类 128–256；爆炸色块另有一层描边实例。
- 贴花：履带印与弹坑各一个 `InstancedMesh`（各 120 实例，环形覆盖最旧的）。
- 飘字：DOM 元素池（24 个），投影到屏幕。
- API：`burst(pos, size)`、`dust(pos)`、`tracer(from, to)`、`muzzleFlash(pos, dir)`、`casing(pos)`、`scorch(pos, r)`、`trackMark(pos, heading)`、`floatText(pos, text, kind)`、`update(dt, camera)`。

- [ ] **Step 2：截图验收**

- 在测试场景依次触发爆炸、曳光、尘土、飘字，截图检查造型与描边。

## 里程碑 3：战斗

### Task 13：主循环装配、错误处理与自适应

**Files:**
- Modify: `src/main.js`
- Modify: `index.html`

- [ ] **Step 1：装配 Game 类**

- 渲染器、场景、环境、相机、输入、世界、玩家、特效；每帧顺序：Input → Player → Director → Enemies → Projectiles → Pickups → 碰撞分离 → Vfx → Camera → 渲染 → Hud。
- 移除 Task 8–12 的临时测试场景。

- [ ] **Step 2：时间步**

- 可变 dt，上限 1/30 秒；页面隐藏时不累积（自动暂停）。

- [ ] **Step 3：自适应与错误处理**

- 窗口尺寸变化：渲染器、相机、HUD 自适应。
- WebGL 不可用：显示可读提示面板，不启动游戏。
- WebGL 上下文丢失：显示提示，监听 `webglcontextrestored` 后恢复。

- [ ] **Step 4：验收**

- 缩小再放大窗口，画面自适应；控制台无报错。

### Task 14：武器、弹道与可摧毁物


**Files:**
- Create: `src/game/projectiles.js`
- Modify: `src/game/player.js`
- Modify: `src/game/world.js`

- [ ] **Step 1：主炮**

- 装填计时；开火生成炮弹（速度 85、寿命 1.6、水平平飞）。
- 每帧扫掠判定（`segmentCircleHit`）：敌人、岩石、可摧毁道具；命中后爆炸，对半径 4.5 内敌人造成爆炸伤害（边缘衰减到 30%），对直接命中者造成 60。
- 命中岩石即爆；命中仙人掌或木箱则摧毁；命中油桶则引爆（对敌人 80、半径 6，对玩家 25）。
- 主炮爆炸不伤玩家。
- 炮弹半径 0.3；命中效果：击退敌人（冲量 6）、震屏（`camera.addTrauma`）、炮管后坐 0.4、车体晃动。
- 计分接线：开火时 `score.noteShot()`，炮弹直接命中或爆炸波及至少一个敌人时 `score.noteHit()`（每发最多一次）。

- [ ] **Step 2：同轴机枪**

- 按住右键或空格：9 发/秒、7 伤害、射程 50、散布 0.012 的即时射线；被岩石阻挡；可摧毁仙人掌与木箱；不能引爆油桶。

- [ ] **Step 3：敌方弹道**

- 敌方子弹：直线飞行，扫掠判定玩家（水平距离小于玩家半径且高度低于 2.5），被岩石阻挡。
- 迫击炮弹：抛物线，落地即爆，落点有预警圈。

- [ ] **Step 4：脚本验收**

- 放几个靶子与道具：开火 → 靶子受伤/被摧毁、油桶爆炸、机枪打掉木箱；控制台无报错。

### Task 15：敌人与 AI

**Files:**
- Create: `src/game/enemies.js`

- [ ] **Step 1：实现 EnemyManager 与四种普通敌人**

- `spawn(type, x, z, wave)`、`update(dt)`、`damage(enemy, amount, opts)`、`clear()`、`list`。
- 无人机：高度 1.6，11–15 单位绕圈，每 1.4 秒射 1 发。
- 突袭车：保持 18–24 单位绕行，每 2.2 秒 2 连发。
- 自爆车：直线冲撞，接触（距离小于半径和加 0.3）即爆炸：半径 5、对玩家 30；被击毁时对周围敌人造成 40。
- 迫击炮塔：固定，每 3.2 秒抛射（飞行 1.6 秒、预警圈半径 3.5、伤害 22）。
- 碰撞分离：敌我、敌敌、障碍；自爆车与冲撞中的 Boss 豁免与玩家的分离。
- 脱困：连续 1.5 秒位移小于预期速度 20% 时切线绕行 1 秒；仍不行则传送到出生环上最近的合法点。

- [ ] **Step 2：实现 Boss**

- 生命 1100 + 500 × (阶数 − 1)，伤害 × (1 + 0.25 × (阶数 − 1))。
- 固定顺序循环：主炮齐射 6 秒 → 停 1.5 → 冲撞（预警 1 + 冲刺 1.6）→ 停 1.5 → 迫击炮雨 4 秒 → 停 1.5 → 重复。
- 生命首次低于 50% 时召唤 3 架无人机，之后每 12 秒一次，不打断招式。

- [ ] **Step 3：截图与脚本验收**

- 逐种生成并截图；检查移动、射击、死亡爆炸；控制台无报错。

### Task 16：掉落与拾取

**Files:**
- Create: `src/game/pickups.js`

- [ ] **Step 1：实现**

- 维修包：掉落率 12%，玩家装甲低于 30% 时 35%，Boss 必掉 2 个；拾取半径 2.5（受升级加成）；回复 25（受升级加成）；20 秒后消失，最后 4 秒闪烁。

- [ ] **Step 2：验收**

- 脚本：生成维修包 → 玩家靠近 → 装甲回复；截图检查造型。

### Task 17：波次流程、升级应用与游戏结束

**Files:**
- Modify: `src/game/director.js`
- Modify: `src/game/player.js`
- Modify: `src/main.js`

- [ ] **Step 1：运行时导演**

- `Director` 类：`startWave(n)`、`update(dt)`（按 `spawnInterval` 与 `concurrentCap` 刷怪）、`remaining`（未刷 + 场上）。
- 刷怪与升级抽取各用一个可设种子的随机源。

- [ ] **Step 2：阶段机**

- `INTRO`（2.5 秒横幅）→ `ACTIVE` → `CLEAR`（`timeScale` 0.35，持续 0.6 秒，结算清波奖励）→ `UPGRADE`（模拟暂停，三选一）→ 下一波 `INTRO`。
- 升级应用：`applyUpgrade` 后同步护盾、连锁爆炸、战地回收等效果。
- 护盾：抵挡一次伤害后进入充能（14/12/10/8 秒）。
- 连锁爆炸：无人机、突袭车、迫击炮塔被击毁时触发，只伤敌人，递归深度上限 3。
- `INTRO` 阶段模拟正常运行（玩家可移动、瞄准、开火），只是不刷怪。
- 受伤接线：实际扣除装甲时才 `score.noteDamage()`；护盾抵挡的伤害不算受伤。
- Boss 击杀计分：2000 × 阶数。
- 存档接线：`localStorage` 不可用时退回内存 storage 实例。
- 装甲归零：`timeScale` 0.3 持续 1.5 秒后进入结算。

- [ ] **Step 3：调试钩子**

- `window.__game` 暴露只读快照 `state()`（状态、阶段、波数、得分、玩家位置与装甲、敌人数、绘制调用数）与测试辅助 `debug`（`spawn(type)`、`setWave(n)`、`killAll()`、`setHp(n)`）。

- [ ] **Step 4：脚本验收**

- 用调试钩子快进：清波 → 升级 → 下一波；生成 Boss 波；把装甲设为 1 后受伤 → 结算。

## 里程碑 4：界面与音频

### Task 18：HUD

**Files:**
- Create: `src/ui/hud.js`
- Modify: `index.html`

- [ ] **Step 1：实现**

- 左上装甲条与护盾；上中波次与剩余敌人、Boss 血条；右上得分、连击倍率、最高分；下中主炮装填环；左下雷达（车头朝上，范围 60）；屏幕横幅；自定义准星；受伤方向指示；低装甲红边；飘字。
- 漫画风样式：粗描边、倾斜色块、高对比。

- [ ] **Step 2：截图验收**

- 战斗截图检查各元素位置与可读性。

### Task 19：菜单与状态机

**Files:**
- Create: `src/ui/menus.js`
- Modify: `src/main.js`
- Modify: `index.html`

- [ ] **Step 1：实现**

- `TITLE`：实时 3D 背景（镜头环绕坦克）、游戏名、开始按钮、操作说明、最高分。
- `PAUSED`：继续、重新开始、返回标题。
- `UPGRADE`：三张卡片（名称、等级、效果）。
- `GAMEOVER`：得分、波数、击杀、命中率、存活时间、最高连击、是否破纪录、再来一局、返回标题。
- 快捷键：Esc / P 暂停，M 静音，F 全屏；页面失焦或隐藏时自动暂停。
- 最高分、最好波数、静音写入本地存档。

- [ ] **Step 2：截图验收**

- 四个界面逐一截图检查。

### Task 20：音效

**Files:**
- Create: `src/core/audio.js`

- [ ] **Step 1：实现**

- WebAudio 合成：引擎（随速度变调）、主炮、机枪、爆炸（大/小）、命中、拾取、界面点击、波次号角、Boss 警报、低装甲提示。
- 主音量、静音、首次用户操作时恢复 AudioContext；任何失败都不影响游戏。

- [ ] **Step 2：验收**

- 脚本检查：点击后 AudioContext 状态为 running；各音效触发无异常。

## 里程碑 5：整体验证与打磨

### Task 21：整体验证

**Files:**
- Modify: 必要时的修复

- [ ] **Step 1：单元测试**

Run: `npm test`
Expected: 全部 PASS。

- [ ] **Step 2：构建与静态检查**

Run: `npm run build`
Expected: `dist/index.html` 不含 `type="module"`，不含 http(s) 外链。

- [ ] **Step 3：file:// 冒烟**

- 直接打开 `dist/index.html`：标题界面出现，控制台无报错。若内置浏览器禁止 `file://`，用网络面板确认零外部请求代替。

- [ ] **Step 4：完整流程实机验证**

- 脚本走完：标题 → 开始 → 移动与开火 → 清波 → 升级 → Boss 波 → 阵亡 → 结算 → 再来一局。
- 每个阶段截图；控制台无报错；`state().drawCalls` 不超过约 300。

### Task 22：手感与画面打磨

**Files:**
- Modify: `src/config.js` 及相关模块

- [ ] **Step 1：数值微调**

- 按实机手感调整敌人强度、升级幅度、相机参数；只改数值，不改机制。

- [ ] **Step 2：画面打磨**

- 对照规格 §9 的七层画面逐层检查截图，补齐不足的细节（云、远景、地面、特效）。

- [ ] **Step 3：最终回归**

- 重新执行 Task 21 的全部步骤。
