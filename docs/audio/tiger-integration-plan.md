# 虎式音效接入方案

> 目标：把 `docs/audio/tiger/` 里抽出的虎式采样，替换/扩展到游戏现有的采样音效层。
> 状态：**已实施**（P0 + P1，2026-12-05；P2 未做，见 §9）。上游物料清单见 `docs/audio/tiger/manifest.json`，抽取工具 `tools/audio/tiger_pack.py`。
> 约束：保持"单文件离线、`file://` 双击可玩、零网络请求"；只换**物理声**（主炮/引擎/履带），13 个信息音继续合成。

---

## 1. 为什么值得换

现有 10 条采样里，和"载具"有关的只有 4 条：`cannon_01/02`（通用近距坦克炮）、`engine_loop`（`centauro_idle` 一段）、`track_loop`（通用 `track_hit_middle`）。虎式这套的价值在三个现有素材没有的东西：

| 现有 | 虎式素材 | 差别 |
| --- | --- | --- |
| `engine_loop` 单条变速 0.72–1.28 | `tiger_sla_idle` / `_66` / `_99` 三段 | 变速播放会把 8 缸机的共振点一起拉走，三段实测录音交叉淡化才像"换挡" |
| `track_loop` 单层 | `VEH_Tank_Tiger_I_Tracks_Wave` + `…Tracks_Scrape_Wave` | 有"行进 + 刮蹭"两层，转向时可以只推刮蹭层 |
| `cannon_01/02` 两个变体 | 88mm `Wave_1/2/4` + `CoreBass` + `body_INT` + `Turret` + `far-att` | 一条炮声可以按"车外主体 / 低频 / 车内 / 炮塔内混响 / 远景"叠出来 |

另外虎式是**重量感**这条设计支柱最直接的听感来源（`docs/design/05-core-loop.md` 的四条支柱之一）。

**取舍要写清楚**：本作玩家单位设定是"轻型坦克"（`docs/design/06-combat.md`），虎式是 57 吨重型。用它的炮声与履带没问题（低频厚、冲击强，符合"重量感"），但**引擎声会显得比车体沉**。三种处理：

1. **接受**（推荐）：把设定读作"中型载具"，音色厚一点反而强化支柱；
2. 引擎仍用 `centauro_idle`（轮式、轻快），只换炮与履带；
3. 把玩家单位改设定为虎式（美术不用动，模型是程序化的），同步改文档。

---

## 2. 进游戏的子集（12 条，159 KB）

不是 18 条全上。按"每 KB 换到的听感"筛：

| # | 进游戏 id | 来源 | 时长 | OGG | 用途 |
| --- | --- | --- | --- | --- | --- |
| 1 | `tiger_fire_1` | `88mm_KwK36_Wave_1` #428 | 1.28s | 14.0 KB | 主炮变体 A（40%） |
| 2 | `tiger_fire_2` | `88mm_KwK36_Wave_2` #454 | 1.19s | 13.3 KB | 主炮变体 B（35%） |
| 3 | `tiger_fire_4` | `88mm_KwK36_Wave_4` #593 | 1.22s | 13.4 KB | 主炮变体 C（25%） |
| 4 | `tiger_engine_idle` | `tiger_sla_idle` #2536 | 3.00s | 25.2 KB | 引擎段 1（0–40% 速度） |
| 5 | `tiger_engine_mid` | `tiger_sla_66` #1342 | 3.00s | 25.2 KB | 引擎段 2（35–75%） |
| 6 | `tiger_engine_high` | `tiger_sla_99` #190 | 3.00s | 26.0 KB | 引擎段 3（70–100%） |
| 7 | `tiger_tracks` | `VEH_Tank_Tiger_I_Tracks_Wave` #739 | 2.00s | 21.6 KB | 履带行进层 |
| 8 | `tiger_tracks_scrape` | `…Tracks_Scrape_Wave` #775 | 2.00s | 20.3 KB | 履带刮蹭层（转向） |
| 9 | `tiger_trigger` | `88mm_InternalFire_Trigger-001` #327 | 0.38s | 6.8 KB | 击发瞬态（叠在炮响前 0 ms） |
| 10 | `tiger_corebass` | `88mm_CoreBass-001` #147 | 2.00s | 18.3 KB | 低频主体（−6 dB 叠层） |
| 11 | `tiger_body_int` | `88mm_cannon_body_INT_01` #103 | 2.20s | 19.7 KB | 车内视角炮声（Z 近机位或按距离） |
| 12 | `tiger_far` | `88mm_cannon_far-att_03` #79 | 2.60s | 20.4 KB | 远景炮声（可选，P2） |

合计 **≈ 225 KB**；若 P0 只上 1–8（主炮 3 + 引擎 3 + 履带 2）则是 **159 KB**。

### 包体账

| 项 | 字节 | 说明 |
| --- | --- | --- |
| 现有 `dist/game.js` | 820,069 | 含 10 条采样（134 KB OGG → 183 KB base64） |
| 移除 `cannon_01/02` + `engine_loop` + `track_loop` | −72.8 KB OGG（−97 KB base64） | 这 4 条被替换 |
| 加入 P0 的 8 条 | +159 KB OGG（+212 KB base64） | base64 膨胀 4/3 |
| **P0 后预计** | **≈ 935 KB** | 仍 < 1 MB |
| P1 再加 4 条（9–12） | +65 KB OGG（+87 KB base64） | ≈ 1.02 MB |

---

## 3. 代码改动地图

现有采样层：`samples.js`（数据）→ `bank.js`（解码进 Map）→ `sample-map.js`（事件→变体/增益/并发）→ `voice.js`（一次性声部）→ `engine.js` / `track.js`（循环层）→ `index.js`（总线、duck、`stats()`）。

### 3.1 资源

- 把 `docs/audio/tiger/` 里选中的 8–12 个 `.ogg` **复制**到 `assets/sfx/tiger/`（`docs/` 只留试听页，不参与构建）。
- `tools/audio/build_sfx.py` 不动；另加 `tools/audio/sync_tiger.py`（或在 `tiger_pack.py` 加 `--to-assets`），保证"重新生成 → 复制"一步完成。

### 3.2 `src/core/audio/samples.js`

加 12 条 import 与 `SAMPLE_DATA` 键，删掉 `cannon_01/02`、`engine_loop`、`track_loop` 四个键（P0 阶段可先保留，用开关做 A/B，见 §6）。

### 3.3 `src/core/audio/sample-map.js`（核心改动）

```js
cannon: {
  ids: ["tiger_fire_1", "tiger_fire_2", "tiger_fire_4"],
  weights: [0.4, 0.35, 0.25],
  gain: 0,
  rate: [0.97, 1.03],      // 已分段录过，速率收窄
  gap: 0.05,
  voices: 3,
  layers: [                // P1：分层叠加（voice.js 按层再开声部）
    { ids: ["tiger_trigger"], gain: -6, delay: 0 },
    { ids: ["tiger_corebass"], gain: -6, delay: 0.01 }
  ]
}
```

循环层从"一条"改成"一组"：

```js
export const ENGINE_LOOPS = [
  { id: "tiger_engine_idle", upTo: 0.40 },
  { id: "tiger_engine_mid", upTo: 0.75 },
  { id: "tiger_engine_high", upTo: 1.00 }
];
export const TRACK_LOOPS = { move: "tiger_tracks", scrape: "tiger_tracks_scrape" };
```

`SAMPLE_ORDER`：一次性音排前（`tiger_fire_*`、`tiger_trigger`、`mg_*` …），循环层排后。

### 3.4 `src/core/audio/engine.js`（三段交叉淡化）

现状：单条 `src`，`playbackRate = 0.72 + 0.56·r`，gain `0.1 + 0.16·r`。

改为：建 **3 条常驻 `BufferSource`（loop）**，每段一个 Gain：

```
ratio r ∈ [0,1]
w_idle = clamp(1 - r/0.40, 0, 1)
w_mid  = clamp(min(r/0.40, (0.75-r)/0.35), 0, 1)
w_high = clamp((r-0.40)/0.35, 0, 1)      // 0.40→0.75 之间淡入
```

- 权重用 `setTargetAtTime(..., 0.15)`，段间重叠 0.15s，避免"台阶"；
- 每段再叠 ±3% 的 `playbackRate` 微调（`0.97 + 0.06·段内进度`），让同一段在两端也不机械；
- 三条源**起始相位错开**（`start(0, 0.4)` / `start(0, 1.1)` / `start(0, 2.3)`），否则同段频率会相位抵消；
- 停驶：只留 `w_idle × 0.55`，不归零（怠速感）；
- 合成振荡器兜底逻辑保留（`e.g.gain → 0`），`?nosample=1` 时完全不建采样。
- 运行时成本：3 条 3s@32kHz 单声道 = 各 96k 采样 → float32 约 384 KB，合计 **≈1.15 MB PCM**（现有 1 条 0.38 MB）。

### 3.5 `src/core/audio/track.js`（两层）

- `move` 层：`gain = min(0.18, r·0.22)`，`rate = 0.82 + 0.5·r`；
- `scrape` 层：`gain = |steer| > 0.1 ? min(0.12, r·0.16) : 0`，`rate = 0.9 + 0.3·r`；
- 两层都 `loop = true`，淡出 0.2s（松开油门时先掉 scrape）。

### 3.6 `src/core/audio/voice.js`（支持 `layers`）

- 抽出 `spawn(sys, id, gain, rate, delay)`；
- `playEvent` 先取主变体，再 `for (layer of ev.layers)` 各 `spawn` 一次；
- 声部计数按**实际节点数**累加（现有按事件名计数会漏算层），`TOTAL_VOICES` **保持 24**（按节点计数后这个上限才有意义，测试 `:53-55` 不用改）；
- 任一 `BufferSource` 失败只丢弃该层，不影响主声部。

### 3.7 `src/core/audio/index.js`

- `setEngine(ratio, on, steer)` 不变（签名已够用）；
- `stats()` 增加 `engineStage`（当前主段）与 `trackLayers`，便于无头验收；
- `?sfx=legacy` 开关：加载旧 4 条（保留文件），走旧映射；`?nosample=1` 语义不变。

### 3.8 `tests/audio.test.js`

现有 6 条用例对替换**有硬约束**，改代码时必须同步：

| 现有用例 | 约束 | 替换后要做什么 |
| --- | --- | --- |
| `:13-27` 映射合法性 | `weights` 之和必须 = 1；`gain ∈ [−12, 8]`；`rate[0] > 0.5`；`voices ≤ 8`；`gap ∈ (0, 0.5]` | 新 cannon 权重 0.40/0.35/0.25 正好为 1；叠层 gain −6 合法 |
| `:29-34` 合成兜底 | 每个事件必须有 `SOUNDS[name]` 或 `synth:false` | cannon/engine/track 都已有合成兜底，不用改 |
| `:36-43` 解码顺序 | `SAMPLE_ORDER` 必须覆盖所有 `SAMPLE_MAP.ids` 与 `LOOP_SAMPLES` 的值 | 改名 `LOOP_SAMPLES → ENGINE_LOOPS/TRACK_LOOPS` 后**必须**改这一段 |
| `:45-51` 变体权重 | `pickVariant(cannon, ()=>0)` = 首个 id、`0.999` = 末个 | 断言里的 id 会变，跟着改 |
| `:53-55` 声部上限 | `TOTAL_VOICES === 24` | **建议保持 24**（改为按节点计数），就不用动这条 |
| `:57-65` base64 | 与采样无关 | 不动 |

新增 4 条：

1. `ENGINE_LOOPS` 三段 `upTo` 递增且末段 = 1.0；
2. `TRACK_LOOPS.move/scrape` 都在 `SAMPLE_ORDER` 里；
3. `layers` 的 id 都存在，且 `gain ≤ 0`（叠层只能减不能加）；
4. cannon 三个变体权重与 `SAMPLE_ORDER` 一致（防止复制粘贴漏一条）。

---

### 3.9 改动清单（文件 / 行 / 动作）

| 文件 | 现状 | 动作 |
| --- | --- | --- |
| `assets/sfx/tiger/*.ogg` | 不存在 | 从 `docs/audio/tiger/` 复制选中的 8 条（P0） |
| `src/core/audio/samples.js:3-25` | 10 条 import + `SAMPLE_DATA` | 加 8 条、删 4 条旧键（`cannon_01/02`、`engine_loop`、`track_loop`） |
| `src/core/audio/sample-map.js:3-49` | cannon 2 变体 | cannon → 3 变体 + 权重 + 收窄 `rate` |
| `src/core/audio/sample-map.js:52-55` | `LOOP_SAMPLES` 两条 | 拆成 `ENGINE_LOOPS`（3 段）+ `TRACK_LOOPS`（2 层） |
| `src/core/audio/sample-map.js:58-69` | `SAMPLE_ORDER` 10 条 | 换成新 id，循环层排后 |
| `src/core/audio/engine.js:32-53` | `ensureSampleEngine` 建 1 条 | 建 3 条，起始相位错开 |
| `src/core/audio/engine.js:55-75` | `updateEngine` 单条 `rate 0.72–1.28` | 三段权重 + 段内 ±3% 微调 |
| `src/core/audio/track.js:8-26` | 单层 | 建 move + scrape 两层 |
| `src/core/audio/track.js:28-42` | 单层增益 | 两层分别按 `ratio` / `steer` 控制 |
| `src/core/audio/voice.js:5-49` | 单次 `spawn` 内联 | 抽 `spawn()`，支持 `ev.layers`，按节点计数 |
| `src/core/audio/index.js:139-148` | `stats()` | 增加 `engineStage`、`trackLayers` |
| `tests/audio.test.js:36-51` | 断言旧 id | 同步新 id、`ENGINE_LOOPS/TRACK_LOOPS` |

---

## 4. 分期

| 阶段 | 内容 | 体积 | 验收重点 |
| --- | --- | --- | --- |
| **P0** | 主炮 3 变体、引擎 3 段、履带 2 层，替换旧 4 条 | ≈935 KB | 引擎换段无断点；主炮分布合理；测试全过 |
| **P1** | `layers` 分层（trigger/corebass）、车内炮声（`tiger_body_int` 按近机位 Z 或距离） | ≈1.02 MB | 叠层不糊、并发上限生效 |
| **P2** | 远景炮声 `tiger_far`、命中材质变体、引擎启动/熄火一次性、排气层 | ≈1.05 MB | 包体与版权复核 |

---

## 5. 验收清单

- [ ] `npm run build` 后 `dist/game.js` ≤ 1.0 MB（P0）/ ≤ 1.10 MB（P2）
- [ ] `npm test` 全绿（含新增 4 条音频用例）
- [ ] 默认页 `__game.game.audio.stats()`：`bank` = 8（P0）/ 12（P1）、`failed` 为空
- [ ] `?nosample=1`：`sampleOn=false`、`bank=0`、无异常、纯合成可玩
- [ ] 引擎：静止→满速推进 3 秒，阶段切换处无"咔"、无音量跳变（可用 `OfflineAudioContext` 录 30s 或人耳）
- [ ] 履带：只转向时 scrape 层可见（`stats().trackLayers.scrape > 0`）
- [ ] 主炮：连开 200 发，`plays.cannon` 变体分布 ≈ 40/35/25（±5%）
- [ ] 单帧音频节点数不超过 `TOTAL_VOICES`；连续爆炸 10 次不爆音（compressor 后峰值 ≤ 0 dBFS）
- [ ] 首屏解码：12 条 ≤ 150 ms（`bank.js` 分帧已在，逐条 `setTimeout(0)`）
- [ ] `file://` 双击 `dist/index.html` 可听、无 console 报错

---

## 6. 回退方案

1. **资源级**：`assets/sfx/tiger/` 整目录删掉 + `samples.js` 的 import 回退，即恢复旧 10 条（旧文件在 P0 验收前不删）。
2. **运行时开关**：`?sfx=legacy` 走旧映射表（保留 `SAMPLE_MAP_LEGACY` 常量，约 40 行），方便 A/B 听感。
3. **`?nosample=1`**：始终可回到纯合成，用于确认"游戏逻辑不依赖采样层"。

---

## 7. 风险与取舍

| 风险 | 说明 | 处置 |
| --- | --- | --- |
| 版权 | 全部来自 Gaijin 的 WT 素材 | 仅本地占位；发布前整体换可商用素材，代码零改动 |
| 包体 | data URL 内联 4/3 膨胀 | 只上 8–12 条；P2 再评估远景层 |
| 引擎三路相位 | 同段频率叠加可能抵消 | 起始相位错开 + 段间重叠 0.15s |
| 音色与设定不符 | 虎式 57 吨 vs 轻型坦克 | §1 三种处理，需产品决定 |
| 响度 | 三段引擎录音响度不一致 | 已在 `tiger_pack.py` 按 −20 dB RMS 校准；接入后用 `stats()` 复核 |
| 解码耗时 | 12 条 × 32–48kHz | 逐条分帧解码，首条就绪即可开火（`bank.get` 返回前回退合成） |
| 素材长尾 | `Wave_*` 尾音 1.2s，连发会叠 | `gap 0.05` + 3 声部上限 + 1.4s 装填，实际不会糊 |

---

## 8. 待定问题

1. 玩家单位要不要顺势改成"中型/重型"设定（影响 `06-combat.md` 的定位段）？
2. 引擎是否保留 `centauro_idle` 的轻快感（只换炮与履带）？
3. P1 的"车内炮声"触发条件：按 `Z` 近机位，还是按相机与车体距离连续插值？
4. 旧 4 条采样在 P0 验收后是否直接删除（省 97 KB base64）？

---

## 9. 实现记录（2026-12-05）

### 9.1 实际落地的 id

上游 `tiger_pack.py` 产出的文件名与 §2 表格里的示意名不同，实现按实际文件走：

| 方案 §2 里的 id | 实际 id | 用途 |
| --- | --- | --- |
| `tiger_fire_1/2/4` | 同名 | 主炮三变体（40/35/25） |
| `tiger_engine_idle` | `tiger_idle` | 引擎段 1（0–40%） |
| `tiger_engine_mid` | `tiger_rpm66` | 引擎段 2（40–75%） |
| `tiger_engine_high` | `tiger_rpm99` | 引擎段 3（75–100%） |
| `tiger_tracks` / `tiger_tracks_scrape` | 同名 | 履带行进 / 刮蹭 |
| `tiger_trigger` / `tiger_corebass` / `tiger_body_int` | 同名 | 主炮叠层（瞬态 / 低频 / 近机位车内声） |
| `tiger_far` | 未启用 | P2 远景层 |

`assets/sfx/tiger/` 共放了 11 条（P0 八条 + P1 三条），`docs/audio/tiger/` 仍是 18 条的完整包与试听页。

### 9.2 改动清单

| 文件 | 改动 |
| --- | --- |
| `src/core/audio/samples.js` | 删 4 条旧采样（`cannon_01/02`、`engine_loop`、`track_loop`），加 11 条虎式 import 与键，共 17 条 |
| `src/core/audio/sample-map.js` | cannon 改成三变体 + `layers`（trigger / corebass / body_int）；`LOOP_SAMPLES` 拆成 `ENGINE_LOOPS`（三段 `upTo`）与 `TRACK_LOOPS`（move/scrape）；`SAMPLE_ORDER` 重排为 17 条 |
| `src/core/audio/engine.js` | 新增 `engineWeights()` / `engineStage()`；`ensureSampleEngine` 建三条常驻循环（起始相位 0.4 / 1.1 / 2.3，对 buffer 时长取模）；`updateEngine` 按权重交叉淡化、段内 ±3% 速率、停驶只留怠速层 |
| `src/core/audio/track.js` | 单层改两层：move（0.18 上限、速率 0.82–1.32）与 scrape（0.12 上限、仅在 `|steer| > 0.1`） |
| `src/core/audio/voice.js` | 抽出 `spawn(sys, id, gain, rate, delay, cap)`；`playEvent` 先主变体再按 `ev.layers` 叠层；声部计数改成**按节点**；新增 `variantPlays` 记录主变体分布 |
| `src/core/audio/index.js` | 新增 `nearAmount`（由 game.js 每帧写入）与 `variantPlays`；`stats()` 增加 `engineStage`、`engineRatio`、`trackLayers`、`nearAmount`、`variants` |
| `src/game/game.js` | PLAYING 分支把 `camera.near` 写进 `audio.nearAmount` |
| `tests/audio.test.js` | 适配新 id 与 `ENGINE_LOOPS/TRACK_LOOPS`；新增 7 例：三段 `upTo` 递增、权重连续且和为 1、主段判定、履带两层登记、叠层合法（增益 ≤ 0、有 `nearOnly` 层）、三变体与解码顺序一致、10000 次抽样的 40/35/25 分布 |
| `.gitignore` | `assets/sfx/*.ogg` → `assets/sfx/**/*.ogg`，把 `assets/sfx/tiger/` 也挡在版本库外 |

### 9.3 与方案的差异

| 项 | 方案 | 实现 | 原因 |
| --- | --- | --- | --- |
| 运行时 A/B 开关 | `?sfx=legacy` 走旧映射表 | **未做** | 同时内联新旧两套采样会把包体顶到 1.1 MB+；回退改用 git（`git revert` 本次提交）|
| 车内炮声触发 | 按 Z 近机位或按相机距离连续插值 | **按 `nearAmount ≥ 0.4`** | `nearAmount` 就是 `camera.near`，阈值等价于"按 Z 半程以上"；连续插值需要给叠层加动态增益节点，收益不大 |
| 叠层通用性 | 通用 `layers`（含动态增益） | 通用 `layers` + `nearOnly` 标记 | 只有车内炮声需要条件播放，静态标记更简单 |
| 声部上限 | 建议按节点计数保持 24 | 已按节点计数，仍 24 | 与测试 `:53-55` 兼容 |
| 引擎停驶 | "只留 `w_idle × 0.55`" | `total = 0.10 × 0.55`，只有怠速层权重 | 与"总增益 = 0.10 + 0.16r"同一套基准，避免停驶时音量跳变 |
| 主炮速率 | `[0.97, 1.03]` | 同 | 三段已按不同炮击录音，速率只做微调 |

### 9.4 验收结果

| 项 | 结果 |
| --- | --- |
| `npm run build` | `dist/game.js` = **977 KB**（≤ 1.0 MB，含 17 条采样） |
| `npm test` | **149/149** 通过（含新增 7 条音频用例） |
| `npm run smoke` | 与基线一致（67 calls / 68,135 tris） |
| `stats()`（默认页） | `bank=17`、`bankReady=true`、`failed=[]`、`ctx.state="running"` |
| `?nosample=1` | `sampleOn=false`、`bank=0`、无异常，纯合成可玩 |
| 引擎主段 | r=0→0、0.2→0、0.4→1、0.5→1、0.6→2、0.8→2、1→2，段边界无空档 |
| 履带两层 | 静止 0 / 0；r=0.6 且转向时 move=0.131、scrape=0.095（不转向时 scrape=0） |
| 主炮分布 | 单测 10000 次抽样：40.0% / 35.0% / 25.0%（±3% 内） |
| 近机位叠层 | 远机位节点 `[tiger_fire_*, tiger_trigger, tiger_corebass]`；近机位多出 `tiger_body_int` |
| 节点上限 | 连开 200 发期间 `voiceTotal` 峰值 13（≤ 24） |
| 解码 | 17 条逐条分帧解码，1.2s 内 `bankReady=true`（首条就绪即可出声） |

未验证/未做：人耳听"段间无咔哒"、连爆 10 次峰值 ≤ 0 dBFS（无头环境无音频输出，compressor 路径保持原样）；P2 的远景炮声、命中材质变体、引擎启动/熄火、排气层。
