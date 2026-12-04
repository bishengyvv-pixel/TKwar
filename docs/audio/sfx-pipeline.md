# 音效提取与接入：从 War Thunder 音效包到本项目

> 结论先说：`docs/gamesound/` 里的包是 **FMOD Designer** 打包（不是 Wwise），采样以 **FSB5 + Vorbis** 存在 `*.assets.bank` 里。
> 用 `fsb5` 逐条还原成 Ogg，再做单声道 / 去静音 / 循环交叉淡化 / 软限幅，得到 10 个可直接播放的 `.ogg`（合计 134 KB）。
> 在本项目里**必须以 data URL 内联进 `game.js`**，因为游戏是 `file://` 双击运行、运行时零网络请求，`fetch()` 外部音频会被浏览器拦掉。

---

## 1. 素材包结构

`docs/gamesound/RCSM_Build_September_7_2026/`（解压后 27 个文件）：

- `*.fev`：FMOD Designer 事件工程（`RIFF` → `FEV ` → `FMT `）。
- `*.assets.bank`：真正的采样数据，内部是 `FSB5` 容器，采样名可读（如 `cannon_close_4`）。
- `masterbank.bank` / `masterbank.assets.bank` 里也有 FSB5，但 `SoundFormat=16` 是 fsb5 不支持的变体，GUI 类音效从这里拿不到。

各 bank 的采样数（可用 `probe.py` 复现）：

| bank | 采样数 | 用途 |
| --- | --- | --- |
| tanks_weapons | 1867 | 主炮、机枪、抛壳 |
| tanks_engines | 2599 | 引擎怠速/加速 |
| tanks_effects | 979 | 履带、悬挂、地面 |
| tanks_explosions | 289 | 爆炸 |
| tanks_object_crash | 251 | 撞击、金属命中 |
| tanks_ambient | 40 | 环境底噪 |

采样本身是 **VORBIS** 编码、带名称表，所以不需要猜索引，可以按名字搜。

---

## 2. 环境准备

```powershell
pip install fsb5 soundfile pyogg
```

- `fsb5` 用 `FSB5(data).rebuild_sample(sample)` 还原 Ogg，这一步需要 **libvorbis / libogg**。
- `fsb5.utils.load_lib` 先查系统库，失败后会找**当前工作目录**下的 `lib<name>.dll`。
  所以把 `pyogg` 自带的 `libvorbis.dll`（866 KB）、`libogg.dll`（110 KB）复制到 `tools/audio/lib/`，脚本里先 `os.chdir(LIBDIR)`。
- 解码/写回用 `soundfile`（libsndfile 1.2.2，支持 Ogg Vorbis 读写）。本机没有 ffmpeg / sox，也不需要。

---

## 3. 处理链（`tools/audio/build_sfx.py`）

1. 定位 bank 里的 `FSB5` 魔数 → `FSB5(...)` → `rebuild_sample(idx)` 得到 Ogg 字节。
2. `soundfile` 解码成 float32，`mean(axis=1)` 转**单声道**（游戏是 WebAudio 单声道源 + 空间化）。
3. 去静音：
   - 炮声/爆炸：**只去头部**静音，保留自然尾音（`head_only=True`）。
   - 其它：去首尾静音 + 短淡出（阈值 = 峰值 ×1%）。
4. 循环类（引擎、履带）：`make_loop` 把尾部 120 ms 与头部交叉淡化，消除接缝。
5. 电平：按目标 RMS 归一化（炮 −14 dB、机枪 −16、命中 −15、弹壳 −26、小爆炸 −14、大爆炸 −13、引擎底噪 −20、履带 −22），
   再用 **tanh 软限幅**到 0.80，压掉瞬态峰值、保住主体响度。
6. 写 Ogg Vorbis → 读回检查峰值，超过 0.99 再整体缩一次（编码器会让瞬态小幅过冲）。
7. 写 `manifest.json`（id / file / path / source 溯源 / 时长 / 采样率 / 是否循环 / 字节数）和 `preview.html`。

复现：

```powershell
python tools\audio\build_sfx.py     # 重新生成 assets/sfx/*.ogg + manifest.json + preview.html
python tools\audio\analyze.py       # 打印峰值 / RMS / 频谱重心，检查电平
python tools\audio\embed.py         # 生成 base64 内联版 samples.b64.json + embedded-demo.html
```

---

## 4. 成品清单（`assets/sfx/`）

| id | 来源 | 时长 | 采样率 | 大小 | 在游戏里用在 |
| --- | --- | --- | --- | --- | --- |
| `cannon_01` | tanks_weapons#39 `cannon_close_4` | 1.15 s | 44100 | 13 KB | 主炮开火（近） |
| `cannon_02` | tanks_weapons#111 `cannon_close_3` | 1.25 s | 44100 | 14 KB | 主炮开火（远/变体） |
| `mg_01` | tanks_weapons#13 `M1919_Browning_MG_body_3p_20` | 0.10 s | 48000 | 5 KB | 机枪单发 |
| `mg_02` | tanks_weapons#16 `M1919_Browning_MG_body_3p_15` | 0.10 s | 48000 | 5 KB | 机枪变体（随机交替） |
| `hit_metal` | tanks_object_crash#198 `road_barrier_impact-001` | 0.45 s | 44100 | 7 KB | 炮弹命中敌人/障碍 |
| `casing` | tanks_weapons#21 `shell_50cal_vehicle_28` | 0.60 s | 48000 | 8 KB | 抛壳落地 |
| `explosion_small` | tanks_explosions#3 `Expl_Smoke_Core-001` | 1.40 s | 44100 | 15 KB | 敌人被击毁 |
| `explosion_big` | tanks_explosions#56 `Expl_Med_CoreBass_Close-002` | 2.40 s | 48000 | 21 KB | 油桶殉爆、Boss 死亡 |
| `engine_loop` | tanks_engines#56 `centauro_idle`（截 0.8–4.0 s） | 3.20 s | 48000 | 32 KB | 引擎循环，播放速率随车速 |
| `track_loop` | tanks_effects#39 `track_hit_middle-002` | 0.93 s | 44100 | 14 KB | 履带循环，音量随车速 |

实测电平（`analyze.py`）：

| id | 峰值 | RMS | 频谱重心 |
| --- | --- | --- | --- |
| cannon_01 | 0.86 | −15.6 dB | 1631 Hz |
| cannon_02 | 0.84 | −20.0 dB | 2488 Hz |
| mg_01 | 0.80 | −16.1 dB | 4277 Hz |
| mg_02 | 0.89 | −17.6 dB | 4340 Hz |
| hit_metal | 0.62 | −15.0 dB | 492 Hz |
| casing | 0.37 | −26.2 dB | 7307 Hz |
| explosion_small | 0.82 | −14.5 dB | 1584 Hz |
| explosion_big | 0.80 | −25.7 dB | 1033 Hz |
| engine_loop | 0.33 | −20.1 dB | 2679 Hz |
| track_loop | 0.34 | −22.0 dB | 4345 Hz |

**已知瑕疵**

- `explosion_big` 波峰因数太高（一开始一个尖峰，后面全是低频余震），RMS 只能到 −25.7；接入时给 **+6～8 dB** 补偿，听感才和小爆炸一个量级。
- `cannon_02` 比 `cannon_01` 低 4.4 dB，正好可以当"远/近"两档，或单独 +4 dB。
- `casing` 峰值 0.37 偏小，是刻意留的（很轻的金属落地声），接入时按需 +4 dB。
- 循环素材接缝已处理，但**变速播放**（`playbackRate` 随车速）会让音高一起变，这是坦克引擎的常见做法，可接受；若要不变调需要额外的 granular 处理。

---

## 5. 接入本项目（三种方式）

### 方式 A：data URL 内联进 bundle（推荐）

游戏的约束是「`dist/index.html` 双击即玩、运行时零网络请求」，所以 `fetch('assets/sfx/x.ogg')` 在 `file://` 下会因 CORS 失败。
把 Ogg 转成 `data:audio/ogg;base64,...` 直接写进 JS，用 `AudioContext.decodeAudioData` 解成 `AudioBuffer` 即可，完全不发请求。

体积代价：134 KB 原始 → **179 KB base64**，当前 `dist/game.js` 是 613 KB，加完约 792 KB，仍在 1 MB 预算内。
解码耗时：单条 4–13 ms，10 条全解约 70 ms，可在 `INTRO` 阶段预解。

已验证：`assets/sfx/embedded-demo.html` 用内联 base64 + `decodeAudioData` + `AudioBufferSourceNode` 播放，
10 条全部解码成功、`AudioContext` 运行、无 console 报错（无头 Chrome 实测）。

### 方式 B：外部文件 + fetch

只有在用 `npm run dev`（http://127.0.0.1:5173）或自己起静态服务器时可行。
`file://` 下不行，会破坏"双击即玩"，所以只适合开发期调试。

### 方式 C：当作参考重新录制

如果最终要发行，War Thunder 的采样**版权归 Gaijin**，不能随包分发。
建议保留这套素材作为"音色参考"，用免费可商用库（Kenney、freesound CC0）或自己录，替换 `assets/sfx/` 里的同名文件，脚本与接入代码不用改。

---

## 6. 混音建议

| 事件 | 采样 | 增益 | 其它 |
| --- | --- | --- | --- |
| 主炮 | `cannon_01`/`cannon_02` 随机 | 0 dB | `playbackRate` 0.95–1.05 随机，避免重复感 |
| 机枪 | `mg_01`/`mg_02` 交替 | −3 dB | 9 发/s 时每条错开，别叠出爆音 |
| 命中 | `hit_metal` | −4 dB | 与命中飘字同帧 |
| 抛壳 | `casing` | −10 dB | 每 3 发一次，别每次响 |
| 敌人爆炸 | `explosion_small` | 0 dB | 同屏最多 3 个并发，超出丢弃 |
| 油桶/Boss | `explosion_big` | +6 dB | 独占播放，可 duck 其它音效 200 ms |
| 引擎 | `engine_loop` | −6 dB | 循环，`playbackRate` 0.7→1.25 随速度；停车时降到 0.7 |
| 履带 | `track_loop` | −8 dB | 循环，移动时淡入，静止淡出 |

并发上限建议：主炮 2、机枪 4、命中 4、爆炸 3、抛壳 2；超出直接丢弃最旧的，不做排队。

---

## 7. 版权与清理

- **这些采样只用于本地开发占位**，不要提交到公开仓库、不要随发行包分发。
- 已生成但可删的中间产物：`.tmp-audio-out/`（早期试提取）、`tools/audio/test_extract.py`（单条验证脚本，功能已被 `build_sfx.py` 覆盖）。
- 建议在 `.gitignore` 里加：`docs/gamesound/`、`assets/sfx/*.ogg` 由脚本生成时也可忽略（保留 `manifest.json`）。

---

## 8. 待办

- [ ] 把 `assets/sfx/samples.b64.json` 接进 `src/core/audio.js`：`decodeAudioData` 预解 + 采样层，保留现有合成音作为兜底。
- [ ] 决定发行策略：换可商用素材（方式 C），或只把采样留在开发分支。
- [ ] `explosion_big` 重新挑一条波峰因数更低的采样，或做一次压缩（ratio 4:1）后再归一化。
