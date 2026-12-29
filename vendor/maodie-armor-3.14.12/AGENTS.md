# 项目规则（给人和给 agent 都看）

## 第一条：现场做出来的东西，当场收进项目

任何时候在临时目录（`D:\mc`、桌面、`out/`）写出可复用的脚本、探测方法、payload 生成器、解析器，
**当轮就收进 `scripts/`**，不要留在临时目录等以后。

```powershell
node scripts/adopt.mjs D:\mc\工具.py            # 直接收
node scripts/adopt.mjs D:\mc\工具.py --name pe-strings.py
node scripts/sync-check.mjs                     # 查漂移：已收录 / 已分叉 / 待收录 / 一次性
```

收完补两处，缺一算没交：

1. `package.json` 的 `scripts` 加一条短命令
2. `README.md` 的脚本表加一行（中英各一处）

`patch-*.mjs`、`tmp-*.mjs` 这类一次性补丁脚本不算，`sync-check` 会把它们标成「一次性」不计失败。

## 第二条：文档跟着代码走

改了行为就改文档，别让 README 停在上一版：版本号（标题/徽章/`package.json`/`index.js`）、
changelog 中英双段、验证命令，一次改齐。改完跑：

```powershell
node scripts/integrity.mjs      # 版本一致 / 副本一致 / 88 项
node scripts/verify_plugin.mjs  # 33 条行为
```

## 第三条：阶段表跟目标形态走，不套模板

- Electron/asar 目标 → `reverse-electron` 流水线（P0 解包 → P1 分 `.js`/`.jsc` → P2 接口 → P3 抓包 → P4 按授权型落地）
- native PE → 原逆向流水线
- 证据表同理：`lib/stage-guard.mjs` 的 `PHASE_EVIDENCE_ELECTRON` 与 native 版分开，P2 不再要求 x64dbg 断点

推导不出形态就先用一条命令定性，别凭经验派工具。

## 第四条：技能先加载再动手

技能闸门在 `lib/skill-route-inject.js`：路由置位后只放行只读工具，动手类（`pwsh`/`bash`/`maodie_exec`/`write`/`edit`）
必须先 `skill(name=...)`。闸门只点名**当前这一站**的 skill，其余是候选池。

## 第五条：回执不凑数

阶段守卫 `scripts/stage.mjs` 的验收是关键词硬匹配，写「走完了」没用，得让 `check` 返回 exit 0。
真做不出来就按规则转报告，报告里写明缺哪一项，不硬开完成证。

## 加载不等于使用（硬规则）

skill(name=...) 只是入场券。加载完必须**照技能正文执行**，并把执行痕迹写进回执：

1. 加载后第一件事是读正文里的阶段/命令，按它跑，别转头用自己那套脚本。
2. 交回执：node scripts/stage.mjs mark "<任务>" --skill <名> --note "<正文步骤 + 产物路径 + 实测回显>"。note 少于 12 字符或只有「已完成」这类空话，mark 直接 exit 2。
3. 正文点名了工具（naabu / httpx / nuclei / sqlmap…）就用它；正文说「范围不含子域」才跳过子域。
4. 正文给了输出要求（按优先级排序 / PoC / 证据），汇报就照那个格式交。

## 证据自己检索（每阶段起手第一件事）

不要人工记证据再去翻 skill。每进一个阶段，第一条命令就是：

```
node scripts/auto-stage.mjs <taskId|目标> --top 5 --write
```

它读 `~/.dsh/maodie-stage/<taskId>.json` 里的回执/证据，扫全部 271 个 SKILL.md，按证据词打分排出本阶段该加载的 skill，并把结果写回 `gate`，同时抓出正文里的可执行命令。然后按 gate 顺序加载、照正文命令跑、交回执。
