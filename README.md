# 沙海炮火

第三人称载具射击网页游戏。玩家驾驶**虎式 H1**（[13-tiger-spec.md](docs/design/13-tiger-spec.md) 的 A 案：88mm 主炮 9 秒装填、双 MG34 共用 300 发弹链），Three.js + 原生 ES 模块，用 esbuild 打成单个脚本；模型与贴图全部由程序生成，音效是"内联采样 + 实时合成兜底"，运行时零网络请求。

## 直接玩（不用装任何东西）

双击 `dist/index.html`，用 Chrome、Edge 或 Firefox 打开即可。

- `dist/index.html` 和 `dist/game.js` 必须放在同一个目录
- `game.js` 不要改名，`index.html` 里写死了这个名字
- 不需要联网，也不需要起本地服务

## 操作

| 按键 | 作用 |
| --- | --- |
| W A S D | 驾驶车体 |
| 鼠标 | 转动视角（上下可抬炮）｜炮塔与主炮跟随屏幕中心准星，准星指哪打哪 |
| 鼠标左键 | 88mm 主炮（单发装填 9s，HUD 装填环显示秒数） |
| 鼠标右键 / 空格 | 双 MG34 齐射（同轴 + 炮塔顶部防空枪架；共享 300 发弹链，打空后 3.0s 换弹，HUD 左下显示余弹） |
| Z | 切换近机位（镜头到炮塔顶部的车长塔上方），再按一次回位 |
| Esc / P | 暂停 |
| 1 / 2 / 3 | 清波后的三选一升级 |
| Enter | 在标题和结算界面开始游戏 |
| M | 静音 |
| F | 全屏 |

## 改代码

需要 Node.js 22 或更高（开发时用的是 v24.11.1）和 npm。

```
npm install      # 拉 three 和 esbuild，需要联网
npm run build    # 生成 dist/index.html + dist/game.js
npm test         # 151 个单元测试
npm run smoke    # 无头 Chrome 跑一遍固定剧本，与基线快照比对
npm run check    # lint → test → build → smoke，一条命令全查
npm run dev      # 开发预览：http://127.0.0.1:5173/ ，改代码实时重建并热重载
```

## 开发预览（npm run dev）

起一个本地服务器（默认 `http://127.0.0.1:5173/`，端口可用 `PORT=5174 npm run dev` 改），它做三件事：

1. **实时构建**：esbuild 监听 `src/`，每次保存增量重建 `dist/game.js`（开发模式带 inline sourcemap，不压缩）。
2. **热重载**：构建成功后页面自动刷新；如果你正处在 `PLAYING`，不会打断当前这局，而是在顶部提示“代码已更新”，点它或按 `R` 再刷新。构建失败时页面左下方显示错误位置，修好保存后自动刷新。
3. **实时状态面板**：页面右侧的 `DEV · 实时状态` 面板每 250ms 读一次 `window.__game.state()`，显示状态/阶段、波次与剩余敌人、装甲、得分与连击、命中率、场上敌人、draw calls / 三角形数，以及实测 FPS。按 `F8` 开关面板。

`index.html` 的改动也会被监听并同步到 `dist/index.html`，同样触发热重载。

这套客户端脚本（`scripts/dev-client.js`）只由开发服务器注入到页面里，**不会进 `dist/`**：`npm run build` 的产物仍然是 `index.html` + `game.js` 两个文件，可离线双击运行。

## 打包发给别人

- 只想让对方玩：发 `dist/index.html` 和 `dist/game.js` 两个文件就够了。
- 想让对方能改：整个文件夹打包，但打包前先删掉 `node_modules/`。它约 40 MB、968 个文件，而且里面 esbuild 的二进制是按操作系统编译的，对方换系统就用不了。对方解压后执行 `npm install` 即可。

## 目录

| 路径 | 内容 |
| --- | --- |
| `dist/` | 成品：`index.html` + `game.js` |
| `index.html` | 页面模板，构建时复制到 `dist/` |
| `src/config.js` | 全部数值（血量、伤害、波次、相机等），微调只改这里 |
| `src/core/` | 输入、音效、随机数、数学 |
| `src/game/` | 玩法：玩家、弹道、敌人、掉落、波次、升级、存档 |
| `src/render/` | 描边卡通渲染、场景、模型、特效、相机 |
| `src/ui/` | HUD 与菜单 |
| `src/dev/lineup.js` | 调试用的模型陈列场景 |
| `scripts/` | `build.mjs` 构建、`dev.mjs` 开发服务器、`dev-client.js` 热重载与状态面板、`smoke.mjs` 冒烟、`metrics.mjs` 指标 |
| `tests/` | 单元测试 |
| `docs/` | 设计文档与实现计划 |

## 存档

最高分和最好成绩存在浏览器的 localStorage 里，换电脑、换浏览器或清掉浏览器数据都不会带过去。从本地文件打开时如果浏览器禁用了本地存储，游戏会自动退回内存存档，不影响游玩，只是关掉页面后成绩不保留。

## 音效

- `assets/sfx/` 里的 17 条 `.ogg` 在构建时由 esbuild 的 `dataurl` loader 内联进 `game.js`（base64），运行时**不发任何请求**，`file://` 双击也能响。
- 主炮、机枪、命中、爆炸、大爆炸、抛壳这 6 个事件优先用采样；其余 13 个（UI、号角、警报、受伤、护盾、拾取、迫击炮、Boss 等）继续实时合成，听感更可控。
- 主炮用虎式 88mm 的三段录音（权重 40/35/25），并叠**击发瞬态**与**低频主体**两层；按住 `Z` 切到近机位时再多一层"车内炮声"。
- 采样还没解码完或解码失败时，自动回退到原来的合成音，不报错、不静音；`?nosample=1` 可整包回到纯合成做 A/B 对照。
- 引擎是**三段循环交叉淡化**（怠速 / 66% / 99%，边界 0.40 与 0.75，15ms 段间重叠，每段 ±3% 速率微调），停止时保留怠速层；履带是两层：行进 + 刮蹭（只在转向时推起来）。
- 采样素材目前是本地占位（来源见 `assets/sfx/README.md` 与 `docs/audio/tiger/manifest.json`，**不要随发行包分发**）；`assets/sfx/*.ogg` 与 `assets/sfx/tiger/` 已在 `.gitignore` 里。换成 CC0 素材时保持文件名不变、重跑 `npm run build` 即可。

## 调试参数

在地址后面加参数：

- `?lineup` 模型陈列场景，调美术时用
- 标题页的「受击测试台」按钮（或 `?range`）：载具居中、右键环绕、左键点哪儿打哪儿，面板显示结构/模块/弹药与穿透结果（`B` 装甲盒、`R` 重置、`1–9` 换弹、`F2` 收面板、`Esc` 退出）
- `?range&vehicle=tiger-h1` 指定测试台载具
- `?nowebgl=1` 强制显示"浏览器不支持 WebGL"的提示面板
- `?nosample=1` 关闭采样音效，只用实时合成
- `?seed=12345` 固定随机种子（冒烟测试与复现用）
