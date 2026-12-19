# 新采样接入：外部炮声 / 爆炸 / 引擎 / 履带

2026-12-06。把 `docs/audio/candidates/` 里挑出的外部炮声与爆炸，连同 `docs/audio/tiger/` 的引擎与履带，正式接进游戏。

## 1. 为什么换

上一版主炮用的是 `88mm_InternalFire_*` 家族（`tiger_fire_1/2/4`）—— 车内的炮闩击发与炮塔内混响，**没有炮口爆音**，所以听感上"只有扳机声"。这一版换成外部近距离录音：`cannon_close_4` 的 60–200Hz 能量占比 **75.7%**（旧素材 21.3%），起音 122ms、尾巴短，是典型的"炮口一炸"。

## 2. 事件映射（`src/core/audio/sample-map.js`）

| 事件 | 主声 | 增益 | 速率 | 叠层 | 声部 |
| --- | --- | --- | --- | --- | --- |
| `cannon` | `cannon_blast`（cannon_close_4）70% / `cannon_blast_2`（cannon_close_2）30% | 0 dB | 0.97–1.03 | `cannon_expl` −8 dB（炮口爆音尾，2s）、`corebass_thump` −9 dB（0.3s 低频咚）、`tiger_body_int` −9 dB（仅近机位 Z） | 3 |
| `explode` | `expl_smoke_3`（Expl_Smoke_Core-003） | +2 dB | 0.95–1.08 | — | 3 |
| `explodeBig` | `exp_big`（exp_arty_distant_4，低频 80.5%） | 0 dB | 0.95–1.05 | `corebass_deep`（CoreBass-69）−6 dB | 2 |
| `engineStart` | `tiger_start` | −4 dB | 1.0 | — | 1 |
| `mg` / `hit` / `casing` | 不变 | −3 / −4 / −10 dB | — | — | 4 / 4 / 2 |

- 爆炸三个事件仍走 `fxBus`（`DRY_EVENTS`），不吃主压缩器，也不会被 `duck()` 压低自己。
- `explodeBig` 从旧的 +10 dB 降到 **0 dB**：新素材已按 −14 dB RMS 归一，比旧 `explosion_big`（−25.7 dB RMS）高 11.7 dB，再用 +10 dB 会直接削波。
- `engineStart` 是新增事件，`state-machine.js` 的 `startGame()` 里播一次；`synth: false`，没有采样时静默而不是落回合成的号角。

## 3. 引擎与履带

| 层 | 素材 | 说明 |
| --- | --- | --- |
| 引擎 0 | `tiger_idle` | 怠速，0–40% 速度 |
| 引擎 1 | `tiger_cruise` | 巡航（本次新换，原为 `tiger_rpm66`），40–75% |
| 引擎 2 | `tiger_max` | 全油门（原为 `tiger_rpm99`），75–100% |
| 履带行进 | `tiger_tracks` | 随速度渐强 |
| 履带刮蹭 | `tiger_tracks_scrape` | 只在转向时推起 |
| 启动 | `tiger_start` | 开局一次性 |

三段之间仍按 `engineWeights()` 做 0.15s 交叉淡化；三段是不同录音，切换比原来的 66%/99% 更容易听出"在加速"。

## 4. 文件与包体

| 变更 | 文件 |
| --- | --- |
| 新增 | `assets/sfx/cannon_blast.ogg`、`cannon_blast_2.ogg`、`cannon_expl.ogg`、`corebass_thump.ogg`、`corebass_deep.ogg`、`expl_smoke_3.ogg`、`exp_big.ogg`、`assets/sfx/tiger/tiger_cruise.ogg`、`tiger_max.ogg`、`tiger_start.ogg` |
| 停止引用 | `tiger_fire_1/2/4`、`tiger_trigger`、`tiger_corebass`、`tiger_rpm66`、`tiger_rpm99`、`explosion_small`、`explosion_big`（文件保留在 `assets/sfx/`，回退可用） |
| 解码顺序 | `SAMPLE_ORDER` 18 条，一次性音在前、循环层在后 |

`dist/game.js`：**1,050,645 → 1,094,206 B（+43.5 KB）**。

## 5. 验收

- `npm test` **185/185**。测试改成数据驱动：变体数量/权重从 `SAMPLE_MAP` 读取，引擎三段只校验"互不相同且在解码顺序里"，以后换素材不用改测试。
- 无头 Chrome 打开 `?sfxp`：`bank 18/18`、`failed: []`；触发后 `plays = { engineStart: 1, cannon: 1, explodeBig: 1, explode: 1 }`，实际采样 id `tiger_start / cannon_blast / exp_big / expl_smoke_3`；零 console 报错。
- 试听：`dist/index.html?sfxp`，`1` 主炮、`5` 小爆炸、`6` 大爆炸、`H` 号角。

## 6. 回退

把 `sample-map.js` 的 `cannon` / `explodeBig` / `ENGINE_LOOPS` / `SAMPLE_ORDER` 换回旧 id 即可 —— 旧音频文件都还在 `assets/sfx/`，只是不再被 import（不占包体）。
