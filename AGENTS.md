# AGENTS.md

给在本仓库里工作的 AI / 协作者看的项目说明。请先读完「核心机制」再改 `src/editor/GamePanel.ts`，那里是本项目唯一容易改坏的地方。

## 项目是什么

`editor-dungeon` 是一个 VS Code 扩展：在编辑器**文档里**经营一家地下城补给站「Ember Outpost」——文字模拟经营，没有战斗。

它不是 Webview，也不是面板，而是把游戏画面当作文本直接**插入并实时替换**在当前打开的文档里。玩家不按快捷键，而是像正常打字一样把指令敲进文档，扩展读出这些字符、判定、再把整块画面重绘一次。

这套「文档即画布」的做法参考 `qwerty-learner-vscode` 的 `src/editor/EditorPracticeView.ts`。

## 常用命令

```bash
npm install          # 安装依赖
npm run check        # tsc --noEmit，strict 类型检查（提交前必须通过）
npm run smoke        # 编译到 out/ 并跑游戏逻辑冒烟测试（含一条完整盈利通关路径）
npm run compile      # webpack 打包到 dist/index.js
npm run watch        # 开发时增量打包
```

调试：在 VS Code 里对本仓库按 `F5`（`.vscode/launch.json` 会先执行 `npm run compile`），在扩展宿主里打开任意文本文件，按 `Ctrl+Alt+G` 开始 / 结束（同一个键开关）。

改完代码至少要做到：`npm run check` 通过、`npm run smoke` 通过、`npm run compile` 成功；动过 `GamePanel.ts` 的话，还要在扩展宿主里手工走一遍「开始 → 敲指令 → 回车 → 退格 → 保存 → 结束」并确认文档被逐字还原。

## 目录结构

```
src/
  index.ts              # 扩展入口：命令、上下文键、事件装配、输入缓冲
  editor/GamePanel.ts   # 文档插入/替换引擎（核心，谨慎修改）
  game/Outpost.ts       # 经营、客流、定价、日结算（纯 TS，不依赖 vscode）
  game/world.ts         # 商品、升级、事件、目标金额与租金等数值表
  game/render.ts        # 把 ShopState 渲染成面板文本
  game/types.ts         # 状态与数据结构类型
  game/smoke.ts         # 逻辑冒烟测试（被 npm run smoke 执行，不进打包产物）
  update/updater.ts     # GitHub release 检查与自更新，直连失败时走镜像前缀
dist/index.js           # webpack 产物（git 忽略）
out/                    # tsc 产物，仅供 smoke 使用（git 忽略）
```

## 核心机制（改动前必读）

一次按键的完整链路：

1. 玩家敲字符时**不拦截按键**，字符先被 VS Code 正常插入文档；
2. `onDidChangeTextDocument` 触发，`index.ts` 调 `GamePanel.classifyChange()` 判断这次变更是不是游戏输入；
3. 是输入就更新输入缓冲 / 执行指令；不是就直接返回（**玩家在自己代码里打字必须完全不受影响**）；
4. `GamePanel.renderPanel()` 用 `editor.edit()` 把上一次插入的整块面板文本替换成新画面，顺手把玩家刚敲进文档的字符一起删掉；
5. 自身产生的编辑期间 `internalEdit = true`，事件处理器靠它避免递归。

必须守住的不变量：

- **面板最后一行永远是 `> 输入内容`**。因为光标被放在块末尾，敲下的字符才会正好接在输入行后面。不要往面板末尾追加任何内容。
- 面板文本一律用 `\n` 交给 `GamePanel`，由 `apply()` 按文档 `eol` 统一转换；不要在 `render.ts` 里自己拼 `\r\n`。
- 玩家按键有两种落点，必须分开记账，否则会残留字符或吃掉换行：
  - 落在块尾之后 → `pendingStart` + `pendingTyped`（块外，需要单独删除）；
  - 落在块内输入行上（面板末尾带换行时就是这种情况）→ `pendingInside`（整块替换时会一起吞掉）。
- `block.text.length` 记录的是**上一次渲染时**的块长度，文档当前真实长度要用 `block.text.length + pendingInside`；查看块内容一律走 `readBlock()`，不要直接用缓存长度去 `getText`。
- 保存前必须把面板摘掉：`onWillSaveTextDocument` → `beforeSave()` 返回删除 `TextEdit`，`onDidSaveTextDocument` → `afterSave()` 再原地插回。否则游戏画面会被写进用户源码。
- 所有面板编辑都走 `enqueue()` 串行队列，并且带 `undoStopBefore/After: false`；不要绕开队列直接 `editor.edit`。
- 编辑器切换时面板要跟着迁移（`renderPanel()` 内部会 `open()` 到新编辑器并清掉旧文档里的块）。

## 游戏逻辑约定

- `Outpost` 与 `world` / `types` **不允许 import `vscode`**，保证逻辑可以脱离编辑器直接跑测试。
- 随机数走 `Outpost` 内部的 xorshift32，同一 `seed` 必须复现同样结果；不要在游戏逻辑里用 `Math.random()`。
- 指令解析集中在 `Outpost.execute()`，新增指令时同时补英文说明与中文别名（中文别名只是输入快捷方式，不算界面文案），并保持 `help` 文案与 `render.ts` 底部提示行一致。
- 时间模型是「一条动作指令 = 一个时段」：`open` / `buy` / `upgrade` 走 `spendSlot()`，`look` / `status` / `price` / `help` 免费。时段用满自动 `settleDay()`，不要在别处再手动结算。
- 客流、定价容忍度、租金、库存上限等数值全部集中在 `world.ts`（`GOAL_GOLD` / `rentFor` / `capacityFor` / `GOODS` / `UPGRADES` / `EVENTS`），不要在 `Outpost.ts` 里散落魔法数字；`render.ts` 需要用到这些值时也要从 `world.ts` 取，避免面板和实际逻辑对不上。
- 面板宽度是 58 个字符（`render.ts` 的 `WIDTH`），新增文案每行控制在 58 个字符以内，避免在编辑器里折行破坏版面对齐。
- 调整目标金额、商品成本 / 公道价、租金、客流等数值后，必须同步更新 `src/game/smoke.ts` 里对应的断言（末尾那段策略循环会一直经营到赚钱通关，数值改崩会直接失败）。

## 代码风格

- TypeScript strict，无分号、单引号、2 空格缩进。
- 注释、日志、界面文案、README 一律用英文；本文件（AGENTS.md）用中文。
- 不引入 UI 框架或额外运行时依赖，`dependencies` 保持为空，全部走 `devDependencies` + webpack 打包。

## 提交与发布

- 提交信息用约定式前缀（`feat:` / `fix:` / `refactor:` / `docs:`），说明用中文。
- 发布前改 `package.json` 的 `version`，然后 `npx vsce package` 生成 `.vsix`（`dist/index.js` 由 `vscode:prepublish` 自动打包）。
