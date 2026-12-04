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
