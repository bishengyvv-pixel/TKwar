# assets/sfx — 开发用占位音效

## 版权警告

这里的 10 个 `.ogg` 取自 **War Thunder 的 RCSM 音效包**（`docs/gamesound/`），版权归 **Gaijin Entertainment**。

- ✅ 只允许在本机开发、试听、调参时使用。
- ❌ 不要提交到公开仓库；不要随 `dist/` 发行包分发；不要用于任何商业或公开演示。
- 发行前必须替换为 **CC0 / 已授权 / 自录**素材，文件名保持不变，代码与构建不用改。

## 文件

| 文件 | 内容 |
| --- | --- |
| `*.ogg` | 10 个成品音效（单声道、峰值 ≤0.99、循环已做交叉淡化） |
| `manifest.json` | 清单：id / 相对路径 / 采样来源 / 时长 / 采样率 / 是否循环 / 字节数 |
| `samples.b64.json` | 同样的 10 条，转成 `data:audio/ogg;base64,…`（供内联打包验证） |
| `preview.html` | 试听页：卡片 + 波形 + 循环开关，双击即可打开（完全离线） |
| `embedded-demo.html` | 内联 base64 的播放验证页（`decodeAudioData` + `AudioBufferSourceNode`） |

## 重新生成

```powershell
python tools\audio\build_sfx.py   # 从 docs/gamesound/ 重新提取 → *.ogg + manifest.json + preview.html
python tools\audio\analyze.py     # 检查峰值 / RMS / 频谱重心
python tools\audio\embed.py       # 生成 samples.b64.json + embedded-demo.html
```

## 替换为可商用素材

1. 准备同名 `.ogg`（推荐单声道，44.1k 或 48k，峰值 −1 dBFS 左右）。
2. 覆盖本目录同名文件。
3. 更新 `manifest.json` 的 `source` / `duration` / `bytes`（或直接用脚本重新生成）。
4. 重跑 `npm run build`，按 [`docs/audio/sfx-integration-plan.md`](../../docs/audio/sfx-integration-plan.md) 的验收清单检查。

制作流程与混音建议见 [`docs/audio/sfx-pipeline.md`](../../docs/audio/sfx-pipeline.md)；
接入方案见 [`docs/audio/sfx-integration-plan.md`](../../docs/audio/sfx-integration-plan.md)。
