# 音效接入方案（Sampled SFX Integration Plan）

> 一句话：把 `assets/sfx/` 的 10 个采样用 esbuild 的 `dataurl` 打包进 `game.js`，
> 在现有 `AudioSys` 里加一层**采样播放器**，`play(name)` 的 18 个事件名一个不改，
> 采样没就绪/解码失败时**自动回退到现有实时合成**。失败不影响游戏，可一键关闭。

版本：v1.0（2026-12-05）　依赖：[`sfx-pipeline.md`](sfx-pipeline.md)（采样怎么来的）

---

## 1. 目标与约束

| 目标 | 说明 |
| --- | --- |
| 零调用方改动 | `game.sfx("cannon")` 等 18 个事件名、`setEngine(ratio,on)`、`setMuted()` 签名不变 |
| 保持离线单文件 | `dist/index.html` 双击即玩，不新增任何运行时网络/文件请求 |
| 可回退 | 一个开关回到纯合成；解码失败自动降级，不抛错 |
| 体积可控 | `dist/game.js` 613 KB → ≤ 800 KB，仍低于 1 MB 预算 |
| 版权隔离 | 采样是 War Thunder 模组素材，**只本地用**；方案里预留替换点 |

**非目标**：空间化（PannerNode）、动态音乐、多语言配音、移动端触摸适配。

---

## 2. 现状盘点

`AudioSys`（`src/core/audio/index.js`，92 行）对外只有 4 个方法：

```js
unlock()                 // 首次用户手势时建 AudioContext
play(name)               // 18 个事件名，MIN_GAP 节流，调用 SOUNDS[name](sys)
setEngine(ratio, on)     // 两路振荡器，频率随速度
setMuted(muted)          // master.gain 0/0.55
```

节点图（现状）：

```
SOUNDS[name] → tone()/noise() → master(gain 0.55) → compressor → destination
                                     ↑
engine 振荡器 ─────────────────────┘
```

事件清单（18 个，来自 `recipes.js`）：

| 分组 | 事件 |
| --- | --- |
| 玩家武器 | `cannon` `mg` |
| 命中/毁伤 | `hit` `explode` `explodeBig` `break` |
| 敌方 | `enemyShot` `mortar` `bossShot` `bossCharge` `summon` |
| 玩家状态 | `hurt` `shield` `lowHp` `pickup` |
| 界面/流程 | `ui` `horn` `bossAlarm` |

采样只覆盖其中 8 个（+2 个新层），其余 13 个继续合成——不是所有音效都值得用采样，UI/警报用合成反而更可控。

---

## 3. 总体架构

```
调用方（sim/game/ui）        game.sfx(name)
                                  │
                        AudioSys.play(name)
                        ┌─────────┴──────────┐
                  bank.ready[name]?        否
                        │是                 │
                  voice.play(...)      SOUNDS[name](sys)   ← 现有合成，兜底
                        │                   │
                        └───────┬───────────┘
                          sfxBus(gain)
                                │
                    master(gain 0.55) → compressor → destination
```

三层职责：

1. **映射层**（`recipes.js` 旁新增 `sample-map.js`）：事件名 → { 采样 id 列表, 增益, 速率范围, 并发上限 }。纯数据，可单测。
2. **采样层**（新增 `bank.js` + `voice.js`）：base64 → `decodeAudioData` → `AudioBuffer`；播放时建 `BufferSource` + `Gain`，结束自动回收。
3. **兜底层**（现有 `SOUNDS`）：采样未就绪或解码失败时无条件使用，行为与今天完全一致。

---

## 4. 资源打包

### 4.1 方案对比

| 方案 | 做法 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A. `fetch('assets/sfx/x.ogg')` | 运行时读文件 | 包体不涨 | `file://` 下被 CORS 拦，破坏"双击即玩" | ✗ |
| B. 构建期生成 `samples.generated.js` | Python 脚本写 JS 模块 | 简单直观 | 183 KB 源码进仓库、每次换素材要重跑脚本 | △ |
| C. esbuild `loader: {'.ogg':'dataurl'}` | `import url from "...ogg"` | 无中间文件、换素材自动生效、构建链最简 | 需要改 `build.mjs` 和 `dev.mjs` 各 1 行 | ✓ 采用 |

### 4.2 打包细节

`scripts/build.mjs` 与 `scripts/dev.mjs` 的 esbuild 配置各加：

```js
loader: { '.ogg': 'dataurl' }
```

新增 `src/core/audio/samples.js`：

```js
import cannon01 from "../../../assets/sfx/cannon_01.ogg";
// …其余 9 条
export const SAMPLE_DATA = { cannon_01: cannon01, /* … */ };
```

- 路径：`src/core/audio/` → 根目录是 `../../../`。
- esbuild 产出 `data:audio/ogg;base64,…` 字符串，**不产生额外文件**。
- 体积：原始 134 KB → base64 179 KB（+33%），`game.js` 约 792 KB。
- 解析成本：179 KB 字符串常量，V8 解析 < 5 ms。

> 备选：把 base64 放 `assets/` 用 JSON 导入。不选是因为 esbuild 的 JSON 导入会多一层对象解析，且路径不如直接 import 直观。

---

## 5. 解码与就绪

```js
// bank.js 伪代码
const ORDER = ["cannon_01","cannon_02","mg_01","mg_02","hit_metal",
               "explosion_small","explosion_big","casing",
               "engine_loop","track_loop"];   // 常用在前，循环在后

export function preload(sys) {
  if (sys._loading) return;
  sys._loading = true;
  (async () => {
    for (const id of ORDER) {
      try {
        const buf = await sys.ctx.decodeAudioData(b64ToArrayBuffer(SAMPLE_DATA[id]));
        sys.bank.set(id, buf);
      } catch (e) { /* 单条失败只影响这一条 */ }
      await nextTick();               // 让出一帧，避免 INTRO 卡顿
    }
    sys.bankReady = true;
  })();
}
```

关键点：

| 问题 | 处理 |
| --- | --- |
| 解码时机 | `unlock()` 里 `_init()` 之后调用 `preload`；此时 ctx 已 running |
| 首帧冷启动 | 第一发炮弹可能早于解码完成 → 自动走合成，听感是"合成炮声"，无静音空档 |
| 阻塞主线程 | 每条之间 `await new Promise(r => setTimeout(r, 0))`；单条 4–13 ms，10 条 < 70 ms |
| 采样率不一致 | 44.1k / 48k 混用，`decodeAudioData` 和 `AudioBufferSourceNode` 自动重采样到 ctx 采样率，无需预处理 |
| 内存 | 解码后 PCM：11.6 s × 48 kHz × 4 B ≈ **2.2 MB**，一次性常驻，可接受 |
| 失败 | 单条 try/catch，失败即 `ready[id] = false`，永久走合成 |

延迟解码（只解前 6 条、引擎按需）作为可选项，不进 P0——2.2 MB 对桌面浏览器不算压力。

---

## 6. 事件映射表

`sample-map.js` 的完整内容（数值可直接落地）：

| 事件 | 采样 id | 变体策略 | 增益 | 速率 | 最小间隔 | 并发上限 | 备注 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `cannon` | `cannon_01` / `cannon_02` | 80% / 20% | 0 dB | 0.96–1.04 | 0.05 s | 3 | 近/远两档随机，主炮每 1.4 s 一发 |
| `mg` | `mg_01` / `mg_02` | 交替 | −3 dB | 0.94–1.06 | 0.045 s | 4 | 9 发/s，靠速率抖动避免机关枪"哒哒哒"过于整齐 |
| `hit` | `hit_metal` | — | −4 dB | 0.90–1.15 | 0.05 s | 4 | 命中反馈，短促；高频多，别盖过炮声 |
| `explode` | `explosion_small` | — | −2 dB | 0.95–1.08 | 0.05 s | 3 | 敌人被击毁 |
| `explodeBig` | `explosion_big` | — | +6 dB | 0.90–1.00 | 0.12 s | 2 | 油桶/Boss；+6 dB 补偿它偏低的 RMS |
| `casing`（新） | `casing` | — | −10 dB | 0.95–1.10 | 0.15 s | 2 | 每 3 发一次，别每次都响 |
| `engine`（层） | `engine_loop` | 循环 | −6 dB | 0.72–1.28 | — | 1 | 速率 = 0.72 + 0.56×速度比 |
| `track`（层） | `track_loop` | 循环 | −8 dB | 0.80–1.40 | — | 1 | 静止淡出，移动且转向时略提 |

继续用合成（13 个）：`break` `enemyShot` `mortar` `bossShot` `bossCharge` `summon` `hurt` `shield` `lowHp` `pickup` `ui` `horn` `bossAlarm`。

**为什么不全换采样**：UI 点击、警报这些是"信息音"，合成音更干净、可精确控制时长和音高；而且采样一多，包体和混音复杂度都涨。

---

## 7. 播放器（voice.js）

```js
play(sys, id, { gainDb = 0, rate = 1, maxVoices = 3 }) {
  const buf = sys.bank.get(id);
  if (!buf) return false;
  if (sys.voiceCount(id) >= maxVoices) return true;   // 已达上限：丢弃，不排队
  const src = sys.ctx.createBufferSource();
  const g = sys.ctx.createGain();
  src.buffer = buf;
  src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * 0.04);
  g.gain.value = Math.pow(10, gainDb / 20) * sys.volume;
  src.connect(g); g.connect(sys.sfxBus);
  src.onended = () => { sys.releaseVoice(id); src.disconnect(); g.disconnect(); };
  src.start();
  return true;
}
```

约束：

- **不排队**：超过并发上限直接丢弃，避免爆炸连发时声音滚成一团。
- **不重叠兜底**：采样路径成功就**不**再播放合成音，二者互斥（`play` 里 `if (samplePlayed) return`）。
- **总声部上限 24**：超过时丢弃最旧的（记 `startedAt`），防止极端情况爆内存。
- 节点在 `onended` 里断开，避免长局累积。

---

## 8. 引擎声改造（engine.js）

现有两路振荡器保留为兜底，新增采样路径：

```
采样就绪后：
  第一次 setEngine：创建 loop BufferSource(engine_loop, loop=true) + gain(0) → 启动
  update：rate = 0.72 + 0.56 × speedRatio，gain = on ? (0.10 + 0.16×ratio) : 0
  切换：把振荡器 gain 在 80 ms 内降到 0 并 stop，采样 gain 淡入到目标值
```

| 参数 | 值 | 理由 |
| --- | --- | --- |
| 速率下限 | 0.72 | 怠速时低沉（原素材是坦克怠速） |
| 速率上限 | 1.28 | 极速时音高上升 78%，听得出"在跑" |
| 淡入/淡出 | 80 ms / 120 ms | 低于这个值会听到咔哒 |
| 停止时 | 保留 0.72 速率、gain 0 | 完全静音会显得"车熄火了" |

履带层（`track.js`，新）：`track_loop` 循环，`gain = clamp(speedRatio×0.18, 0, 0.18)`，转向时 ×1.25；静止 200 ms 后淡出。

---

## 9. 混音与总线

```
采样/合成 → sfxBus(gain 0.9) → master(muted?0:0.55) → compressor → destination
```

- `sfxBus` 是新增的单点，用来做 **ducking** 和后续统一调音量，不改 `master` 语义（存档里的 `muted` 仍只作用于 master）。
- **Ducking（P2）**：`explodeBig` 播放时 `sfxBus.gain` 在 20 ms 内降到 0.62，250 ms 后回 0.9——让大爆炸"压住"其它声音，符合 [04-feedback.md](../design/04-feedback.md) 的重击感。
- 压缩机参数沿用现状（默认阈值 −24 dB、ratio 12），采样叠加后正好防止削波。

---

## 10. 失败与降级矩阵

| 场景 | 行为 |
| --- | --- |
| 浏览器无 AudioContext | `_init` 置 `failed`，`play()` 直接 return（现状不变） |
| `decodeAudioData` 抛错（单条） | 记录一次，该 id 永不使用，走合成 |
| 10 条全挂 | `bankReady` 永不置位，等价于今天的纯合成版本 |
| 静音中 | `play()` 提前 return，不建节点（现状不变） |
| `ctx.state === "suspended"` | 不播（现状），`unlock()` 恢复后继续 |
| 切后台 | 浏览器自动挂起 ctx，回前台 `resume`（现有 `unlock` 已处理） |
| 内存紧张 | 总声部 24 上限 + `onended` 断开，无累积 |
| 构建时漏了资源 | esbuild 直接报错（import 解析失败），不会静默 |

---

## 11. 改动清单

| 文件 | 类型 | 内容 | 预估 |
| --- | --- | --- | --- |
| `scripts/build.mjs` | 改 | `loader: { '.ogg': 'dataurl' }` | 1 行 |
| `scripts/dev.mjs` | 改 | 同上 | 1 行 |
| `src/core/audio/samples.js` | 新 | 10 条 import + `SAMPLE_DATA` 表 | ~20 行 |
| `src/core/audio/sample-map.js` | 新 | 第 6 节映射表（纯数据） | ~40 行 |
| `src/core/audio/bank.js` | 新 | base64→ArrayBuffer、预解码、ready Map | ~80 行 |
| `src/core/audio/voice.js` | 新 | 声部播放、并发计数、总上限 | ~70 行 |
| `src/core/audio/index.js` | 改 | `_init` 建 `sfxBus` + `preload`；`play` 先试采样；`unlock` 传 ctx | ~35 行 |
| `src/core/audio/engine.js` | 改 | 采样循环引擎 + 与振荡器交叉切换 | ~45 行 |
| `src/core/audio/track.js` | 新 | 履带层 | ~50 行 |
| `src/game/game.js` | 改 | `setEngine` 顺带传 `steer`（履带层需要） | 2 行 |
| `src/sim/projectiles/shell.js` | 改 | 每 3 发触发 `casing`（可选，P2） | 3 行 |
| `tests/audio-map.test.js` | 新 | 映射表完整性、增益范围、变体存在 | ~40 行 |
| `docs/audio/sfx-integration-plan.md` | 新 | 本文档 | — |

调用方（`game.sfx` / `AudioSys` 对外方法）**零改动**。

---

## 12. 分阶段落地

### P0 — 能听出是采样（0.5 天）

1. 构建链加 loader，`samples.js` 接入 10 条。
2. `bank.js` 预解码 + `voice.js` 播放。
3. 映射 `cannon` `mg` `hit` `explode` `explodeBig` 五个事件。
4. `?nosample=1` 开关与合成兜底。
5. 验收：主炮/机枪/爆炸听感明显不同于合成；静音开关正常；无 console 报错。

### P1 — 引擎与履带（0.5 天）

1. `engine.js` 采样循环 + 交叉切换。
2. `track.js` 履带层。
3. 验收：停车怠速、加速音高上升、转向履带声变化、切后台再回来不炸音。

### P2 — 打磨（0.5 天）

1. `casing` 抛壳、变体随机、`explodeBig` ducking。
2. 动态增益：低血量时把 `hurt` 提高 2 dB。
3. 验收：连打 30 秒无爆音、无节点泄漏（`ctx.state` + 声部计数稳定）。

---

## 13. 验收清单

- [ ] `npm run build` 产物 `< 820 KB`，`dist/index.html` 双击可玩，无网络请求（DevTools Network 全空）。
- [ ] 首次进入 INTRO 后 200 ms 内 10 条全部解码完成（`__game.audio.bank.size === 10`）。
- [ ] `cannon` `mg` `hit` `explode` `explodeBig` 播放的是采样（声部计数增长，合成未触发）。
- [ ] 引擎：静止 0.72 速率、极速 1.28；`setMuted(true)` 后 master 归零且无残留声部。
- [ ] 把某条 base64 改坏 → 该事件回退合成，其余正常，控制台只有一条 warning。
- [ ] `?nosample=1` 与改动前听感一致（A/B 对照）。
- [ ] 连续玩 3 波，`activeVoices` 峰值 < 24，回落至 0。
- [ ] `npm test` 31 例全过 + 新增映射表测试。
- [ ] 版权说明写进 `assets/sfx/README.md`，发行版构建不含这些采样。

---

## 14. 风险与取舍

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 包体 +179 KB | 首屏解析变慢，`file://` 无 gzip | 仍 < 1 MB；必要时只内联 6 条常用音，循环音用合成 |
| 版权 | 发行即侵权 | 只本地占位；发布前换成 CC0 同名文件，代码不动 |
| 解码卡顿 | INTRO 掉帧 | 分批 + `setTimeout` 让出主线程；实测 70 ms 总量 |
| 采样与合成音色不统一 | 听感割裂 | 映射表只换 5 个"物理声"，UI/警报保持合成 |
| 变调变调 | 引擎速率变化会连带音高 | 坦克引擎可接受；不接受就上 granular（不做） |
| 移动端 | Safari 需手势解锁 | 不在目标平台，`unlock()` 已在点击里调用 |

---

## 15. 待定问题

1. 是否保留合成音作为"低端设备"选项（按 `navigator.hardwareConcurrency` 判断）？倾向否——采样开销很小。
2. `casing` 要不要按主炮发数节流到"每 3 发"？倾向是，否则 1.4 s 一发时太密。
3. 发行素材从哪来：Kenney（CC0）还是自录？决定后只需替换 `assets/sfx/*.ogg` 并重跑 `build_sfx.py` 的清单部分。

---

## 16. 实现记录（2026-12-05）

P0 / P1 / P2 已全部落地，`npm run check` 全绿。

### 实际文件

| 文件 | 行数 | 说明 |
| --- | --- | --- |
| `src/core/audio/samples.js` | 27 | 10 条 `import` + `SAMPLE_DATA` |
| `src/core/audio/sample-map.js` | 92 | 映射表、循环 id、解码顺序、`pickVariant` |
| `src/core/audio/base64.js` | 18 | `dataUrlToBuffer`（独立成纯函数，可单测） |
| `src/core/audio/bank.js` | 62 | 逐条解码 + 失败隔离 |
| `src/core/audio/voice.js` | 60 | 声部播放、并发上限、总声部 24 |
| `src/core/audio/track.js` | 44 | 履带循环层 |
| `src/core/audio/engine.js` | 74 | 振荡器兜底 + 采样循环交叉切换 |
| `src/core/audio/index.js` | 178 | `sfxBus`、`duck()`、`preload`、`play` 采样优先、`stats()` |
| `tests/audio.test.js` | 71 | 映射完整性、权重、解码顺序、base64 共 6 例 |

### 与方案的差异

- 解码顺序 `SAMPLE_ORDER` 放在 `sample-map.js`（纯数据），`bank.js` 只负责解码；`dataUrlToBuffer` 抽到 `base64.js`，Node 测试可以直接 import。
- `casing` 没有合成兜底（映射表里 `synth: false`），`?nosample=1` 时不出声，符合"每 3 发补一层、可有可无"的定位。
- `duck()` 实现在 `AudioSys` 上，`voice.js` 命中 `explodeBig` 时回调，总线 0.9 → 0.62 → 250ms 后回 0.9。
- `setEngine(ratio, on, steer)` 多一个 `steer` 参数；`player.controls` 由 `player.update` 记录，`game.js` 每帧传入。
- `?nosample=1` 在 `AudioSys` 构造时读取，`window.__game.audio` 暴露实例，验收直接调 `stats()`。

### 实测（headless Chrome + `--autoplay-policy=no-user-gesture-required`）

| 项 | 结果 |
| --- | --- |
| 构建产物 | `dist/game.js` = **815,889 B**（796.8 KiB），低于 820 KB 验收线 |
| 解码 | `bank.size = 10`、`bankReady = true`、`sampleFailed = []`、`ctx.state = "running"` |
| 采样播放 | `cannon` / `mg` / `hit` / `explodeBig` / `casing` 各记 1 次，`ui` 走合成 |
| 引擎/履带 | `engine.sample` 与 `track` 均已创建，挂在 `sfxBus` 上 |
| 兜底 | 清空 `bank` 后播放不抛错、不新增采样计数，退回合成 |
| `?nosample=1` | `sampleOn = false`、`bank = 0`，合成音正常 |
| 控制台 | 零报错 |
| 单测 / lint | 118/118、0 error |
| 冒烟 | 与基线逐字段一致（draw calls 66、tris 67,947） |

### 版权处理

`assets/sfx/*.ogg`、`samples.b64.json`、`embedded-demo.html` 与 `docs/gamesound/` 已加入 `.gitignore`，不进仓库；发行前按 `assets/sfx/README.md` 换成 CC0 同名文件即可，代码与构建不用改。

