# 沙海炮火

第三人称载具射击网页游戏。Three.js + 原生 ES 模块，用 esbuild 打成单个脚本；模型、贴图、音效全部由程序生成，运行时零网络请求。

## 直接玩（不用装任何东西）

双击 `dist/index.html`，用 Chrome、Edge 或 Firefox 打开即可。

- `dist/index.html` 和 `dist/game.js` 必须放在同一个目录
- `game.js` 不要改名，`index.html` 里写死了这个名字
- 不需要联网，也不需要起本地服务

## 操作

| 按键 | 作用 |
| --- | --- |
| W A S D | 驾驶车体 |
| 鼠标 | 转动视角，炮塔和主炮跟随屏幕中心的准星 |
| 鼠标左键 | 主炮 |
| 鼠标右键 / 空格 | 机枪 |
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
npm test         # 31 个单元测试
npm run dev      # 开发模式：http://localhost:5173/ ，改代码自动重新打包
```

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
| `scripts/` | `build.mjs` 构建、`dev.mjs` 开发服务 |
| `tests/` | 单元测试 |
| `docs/` | 设计文档与实现计划 |

## 存档

最高分和最好成绩存在浏览器的 localStorage 里，换电脑、换浏览器或清掉浏览器数据都不会带过去。从本地文件打开时如果浏览器禁用了本地存储，游戏会自动退回内存存档，不影响游玩，只是关掉页面后成绩不保留。

## 调试参数

在地址后面加参数：

- `?lineup` 模型陈列场景，调美术时用
- `?nowebgl=1` 强制显示"浏览器不支持 WebGL"的提示面板
