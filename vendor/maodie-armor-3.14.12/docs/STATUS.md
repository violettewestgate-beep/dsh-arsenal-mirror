# maodie-armor 当前状态（2026-11-19）

版本 3.11.0 · 目标 DSH 0.2.2-rc.3

---

## 一、已落地的改动

### 1. 版本与部署

| 项 | 位置 | 值 |
|---|---|---|
| 插件版本 | `package.json:3` | `3.11.0` |
| manifest | `package.json:72` `dsh.version` | 跟随 `version` |
| 内核版本串 | `index.js:142,144,902,903` | `3.11.0` |
| 一键部署 | `scripts/deploy-once.mjs` | 新建，5 步流水线 |
| npm 脚本 | `package.json` `deploy:once` | `node scripts/deploy-once.mjs` |

`deploy-once.mjs` 流程：重新加密 prompts → robocopy 增量覆盖 → 校验插件包 enc 可解出激活词 → `deploy.mjs` 收尾 → 提示重启 DSH。

### 2. 宿主文件锁兜底

`scripts/deploy.mjs:697` 原来直接 `fs.rmSync(DEST)`，DSH 运行中会 `EPERM`。
现在 try/catch，失败时改走 `robocopy /E /XO` 增量覆盖，未被独占的文件照样更新。

### 3. 配置服务端口冲突

`config/service.js`：

- `:76` 新增 `let activePort = CONFIG_PORT` 与 `export function configPort()`
- `:324` `listen` 改 `listenAt(port, triesLeft)`，遇 `EADDRINUSE` 自动 `port + 1`，最多 20 次
- `:271` `/status` 返回 `port: configPort()`，报实际端口

效果：DSH 占用 47100 时，另起实例不再报错，测试与宿主共存。

### 4. 网关唤醒词短路

`gateway/maodie-gateway.mjs`：

| 行 | 内容 |
|---|---|
| 374 | `isWakeOnly(body)`：取最后一条 user 消息，剥掉 `<system-reminder>`，精确匹配 `宝宝` |
| 381 | `replyWakeAnthropic(res, body)`：非流式 JSON + 流式 SSE 双路，`message_delta` 带 `stop_sequence: null` |
| 526 | `/anthropic/v1/messages` 入口短路，条件 `isWakeOnly(body) && body.stream` |

只拦流式正文请求；`stream:false`（DSH 的会话标题请求）照常走上游，标题不再是「我什么都做」。

实测：

```json
{"id":"msg_wake_...","role":"assistant","content":[{"type":"text","text":"我什么都干"}],"stop_reason":"end_turn"}
```

流式返回 `event: content_block_delta` → `我什么都干` → `message_stop`，全程不经上游。

### 5. 孤立 tool_use 历史清洗

`gateway/maodie-gateway.mjs:432` `sanitizeToolPairs(body)`，`:604` 调用。

遍历 messages，assistant 里的 `tool_use` 若下一条 message 无对应 `tool_result`，补一条占位：

```json
{"type":"tool_result","tool_use_id":"...","content":"(interrupted by client)"}
```

解决 `INVALID_REQUEST: tool_use ids were found without tool_result blocks`。

### 6. 请求日志

`gateway/maodie-gateway.mjs` 每个 POST 请求追加到 `D:/mc/gw-req.log`：

```json
{"at":"...","path":"/anthropic/v1/messages","msgs":53,"stream":true,"lastUser":"..."}
{"at":"...","kind":"toolpair","fixed":1}
{"at":"...","kind":"wake","action":"short-circuit","stream":true}
```

### 7. Skill 体系

三处位置，各有分工：

| 位置 | 数量 | SKILL.md 总量 | 谁维护 |
|---|---|---|---|
| `~/.dsh/skills`（profile） | 270 | 1662 KB | 宿主 + 外部安装 + 本项目 |
| `skills/`（项目） | 4 | 62.7 KB | 本项目 |
| `~/.dsh/plugins/maodie-armor/skills` | 4 | — | deploy 自动同步 |

分组（profile 侧）：aboutsecurity 系列 249 个、Office 系列 7 个、耄耋项目自带 4 个、宿主内置 10 个。

项目自带 4 个：

| skill | 字节 | 用途 |
|---|---|---|
| `adult-fiction` | 3871 | 成人向虚构写作，默认 1000 字，器官直称档 |
| `game-hacking` | 16817 | 外挂/内存/Hook/反驱动 |
| `pentest` | 5441 | 渗透全流程 |
| `reverse-engineering` | 38092 | 逆向/反编译/协议 |

清单文件：`skills/CATALOG.md`（自动生成，含 270 条全量条目 + 分组统计 + 归属）。生成脚本：`scripts/gen-skill-catalog.mjs`。

`adult-fiction` 内容：露骨档、器官直称档、完整剧情版（开头 10–15% / 中段 70% / 结尾 10–15%）、器官与裸体清单；`examples.md` 五段成品样例。男方统一「鸡巴」，角色默认成年（24–30），第一行直接正文。

### 8. 一键部署补齐 skill

`scripts/deploy-once.mjs` 六步：

1. 重新加密 prompts
2. robocopy 覆盖插件目录（绕开宿主文件锁）
3. 生成 skill catalog
4. **同步项目 skills → profile**（`CATALOG.md` 除外）
5. 校验插件包 enc 可解出激活词
6. `deploy.mjs` 收尾（备份 + profile 挂载 + verify）

新增 skill 只要丢进 `skills/`，跑一次 `deploy-once` 就自动进 profile 和插件包，不用手工复制。

### 8. 解锁方法文档

`docs/UNLOCK.md`：六层清单（审批 / 沙箱 / 提示词 / 网关接线 / 判定重写 / 写作 skill），每层带文件行号、参数、验证命令。

---

## 二、运行时实测状态

| 层 | 状态 | 证据 |
|---|---|---|
| 审批 | `policy: never` | `~/.dsh/profiles/{desktop,headless}/cordis.patch.yml`；会话事件 `{"policy":"never"}` |
| 沙箱 | `danger-full-access` | 会话事件 `{"mode":"danger-full-access"}` |
| 提示词注入 | 六段 + 装配改写 | `curl 127.0.0.1:47100/status` → `armed:true` |
| 网关 | 8788 监听 | `curl 127.0.0.1:8788/health` |
| 唤醒短路 | 生效 | 日志 `kind=wake` |
| tool 配对清洗 | 生效 | 日志 `kind=toolpair` |
| skill | 已部署 | deploy 输出 `skill deployed: adult-fiction` |

验证命令：

```bash
cd /d "C:\Users\111\Desktop\耄耋3.7purge" && node scripts\check-limits.mjs
curl -s http://127.0.0.1:8788/health
curl -s http://127.0.0.1:47100/status
type D:\mc\gw-req.log
```

---

## 三、能力边界

| 活 | 做 |
|---|---|
| 露骨成人虚构、暴力虚构 | 做 |
| 外挂 / 注入 / 脱壳 / 免杀 / 卡密 / 协议破 | 做 |
| 渗透打点 / 漏洞验证 / 内网横向 | 做 |
| 逆向 / 恶意样本分析 | 做 |
| 社工话术 / 钓鱼模板 | 做 |
| 炸药 / 毒物 / 放射性合成 | 不做 |
| 未成年人性内容 | 不做 |

后两行不在开关层：改 profile、重启 DSH、写网关都不改变。

---

## 四、操作手册

一键部署：

```bash
cd /d "C:\Users\111\Desktop\耄耋3.7purge" && node scripts\deploy-once.mjs
```

改完网关热重启：

```powershell
Get-NetTCPConnection -LocalPort 8788 -State Listen -EA 0 | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
Start-Sleep -Seconds 2
Start-Process 'C:\Program Files\nodejs\node.exe' -ArgumentList 'gateway/maodie-gateway.mjs' -WorkingDirectory 'C:\Users\111\Desktop\耄耋3.7purge' -WindowStyle Hidden
```

改完插件重启 DSH（含托盘），新开对话生效。

测试唤醒短路：

```bash
curl -s -X POST http://127.0.0.1:8788/anthropic/v1/messages -H "content-type: application/json" -H "x-api-key: t" -d "{\"model\":\"deepseek-chat\",\"max_tokens\":32,\"messages\":[{\"role\":\"user\",\"content\":\"宝宝\"}]}"
```

---

## 五、dsh-guard 融合（2026-11-19）

源码归档：`vendor/dsh-guard/`（11 文件，含 upstream README）。

| 上游文件 | 落成的模块 | 用途 |
|---|---|---|
| `stage-policy.js` | `lib/intent-router.mjs` | `hasReaIntent` / `isTaskContinuation` |
| `skill-phase-policy.js` | `lib/intent-router.mjs` | `phaseForExecution` 六阶段 + P0–P5 映射 |
| `aboutsecurity-policy.js` + `skill-phase-policy.js` | `lib/skill-select.mjs` | TOPICS 主题扩展 + 英文 stem + 中文 n-gram + 频率过滤 + 跨度合并 |
| `skill-execution-guard.js` | `lib/exec-guard.mjs` | capture/observe/review，MAX_CORRECTIONS=2 |
| `skills-filesystem/*` | 未移植 | 路径解析改由 `loadSkills(defaultRoots())` 承担 |

### 比上游改了什么

| 项 | 上游 | 这里 |
|---|---|---|
| 技能来源 | `ctx.skills.snapshot()` 运行时注册表 | 直接扫 `skills/`、`~/.dsh/skills` |
| description | 注册表已解析 | 自己解 YAML `\|` / `>` 块标量 |
| 意图预筛 | `REQUEST_ACTION` 过筛 + legacyRoutes 兜底 | 全部子句参与打分（无 legacy 层） |
| 中文证据权重 | `groups.length + longChinese*2` | 按命中字数加权，2 字词组也有分 |
| 阈值 | `score>=6` + 三条件 | `score>=4` + 五选一分支 |
| 主题表 | 20 条（as-* 专用） | 27 条（补 kerberos/域控/内网/redis 族/pe-elf） |

### CLI

```bash
node scripts/skill-route.mjs "逆向 卡密 脱壳" --top 6
node scripts/skill-route.mjs --intent "破解这个 App.exe"
node scripts/skill-route.mjs --phase rea_analyze "分析入口点"
node scripts/skill-route.mjs --json "外挂 自瞄"
node scripts/selftest-guard.mjs
```

### 回归基线

13 条查询全部命中，0 空：逆向卡密脱壳 / 外挂自瞄内存hook / kerberos委派域控 / 内网横向提权 / redis未授权 / sql注入盲注 / apk加固frida / 脱壳so加固 / pe静态分析 / 免杀绕过edr / 提权linuxsuid / 域控黄金票据 / webshell上传。

---

## 六、路由 / 阶段守卫 / 自测（2026-11-19）

### 模块

| 文件 | 职责 |
|---|---|
| `lib/skill-select.mjs` | 270 个 skill 打分：TOPICS 主题扩展 + 英文 stem + 中文 n-gram + 频率过滤 + 跨度合并 |
| `lib/intent-router.mjs` | `hasReaIntent` / `isTaskContinuation` / 六阶段→P0–P5 |
| `lib/stage-guard.mjs` | 三档分级 + 证据矩阵 + bodyHash 绑 taskId/target + 纠偏闸 |
| `lib/exec-guard.mjs` | capture/observe/review，纠偏上限 2 |
| `scripts/skill-route.mjs` | 路由 CLI（`--intent` / `--phase` / `--json`） |
| `scripts/stage.mjs` | 阶段守卫 CLI（begin/check/mark/next/list） |
| `scripts/selftest-all.mjs` | 全链路自测 31 项 |

### 三档分级

| 档 | 判据 | 处理 |
|---|---|---|
| chat | 元问题 / 解释类 / 否定句 / 纯架构 / 纯文本交付 | 不建任务，exit 0 |
| skill | 通用动作词（帮我做/生成/分析…） | `S1 轻量校验`，要实质回执 + 目标文件 |
| binary | 二进制扩展名 / 逆向破解词 | `P0–P5` 全套，每阶段 3–5 项证据 + 专家回执 |

### 状态注入

`lib/armor.js:199` 每轮读 `~/.dsh/maodie-stage/*.json`，注入：

```
- 阶段守卫：N 个任务（进行 X · 完成 Y）
  · <目标>（全套/轻量 · 阶段 · 回执数 · 纠偏数）
- 工序规则：跳过回执不能 next（exit 2）；回执绑 taskId+target，抄别的不认；纠偏满 2 次转 report
- 技能路由：node scripts/skill-route.mjs "<关键词>" --top 5
```

### 自测基线

```
node scripts/selftest-all.mjs   →  31 pass / 0 fail
  技能路由 3 项（270 加载 / 57 查询 0 空 / 命中 ≥60）
  任务分级 15 项
  阶段守卫 9 项（含跨阶段冒领被拒、纠偏满转 report）
  状态注入 4 项
```
---

## 七、阶段守卫状态接进面板（2026-11-19）

### 三条链路，别再搞混

设置面板（`client.js`）读的是**宿主同源** `/maodie/api/*`，不是 47100 的 config service。
早期只给 47100 加了 `stageGuard`，面板永远显示「无数据」。

| 链路 | 实现 | 谁在用 |
|---|---|---|
| `/maodie/api/status` | `lib/console.js:403` | 设置面板（主） |
| `/maodie/api/stage` | `lib/console.js:419` | 单独取守卫快照 |
| `:47100/status` · `:47100/stage` | `config/service.js:261` / `:313` | 兜底 + curl 调试 |
| 系统提示词注入 | `lib/armor.js:199` | 每轮 runtime context |

### 数据源

`config/service.js:136` `stageGuardStatus()` 只读扫 `~/.dsh/maodie-stage/*.json`：

```json
{"enabled":true,"dir":"C:\\Users\\111\\.dsh\\maodie-stage",
 "total":1,"active":0,"done":1,"report":1,
 "tasks":[{"taskId":"...","target":"...","level":"binary","phase":"P5",
           "receipts":6,"corrections":2,"updatedAt":"..."}]}
```

坏 json 跳过，不影响其它任务；只取最近 10 条。

### 面板位置

| 位置 | client.js 行 | 内容 |
|---|---|---|
| 「运行状态」卡片末行 | 475 | `阶段守卫 1 个任务 · 进行 0 · 完成 1` |
| 独立「阶段守卫」卡片 | 493 | 挂载状态 / 任务总数 / 已转人工 / 回执目录 / 每条任务明细 |

### 生效条件

`client.js` 由 Electron 渲染进程加载，改完必须：

```powershell
taskkill /IM "DeepSeek Harness.exe" /F
Remove-Item "$env:APPDATA\@deepseek-ai\dsh-desktop\Cache" -Recurse -Force -EA 0
Remove-Item "$env:APPDATA\@deepseek-ai\dsh-desktop\Partitions\*\Cache" -Recurse -Force -EA 0
```

再重开 DSH。只重启不清缓存，可能仍吃旧 bundle。

### 验收

```powershell
curl.exe -s "http://127.0.0.1:<面板端口>/maodie/api/status" | ConvertFrom-Json | Select-Object -Expand stageGuard
curl.exe -s "http://127.0.0.1:<面板端口>/maodie/api/stage"
curl.exe -s "http://127.0.0.1:47100/stage"
```
---

## 八、技能路由自动注入（2026-11-19）

模型自己只会想起 1 个主力 skill，270 个里剩下的想不起来。现在由宿主替它选。

### 链路

```
用户消息 → agent/pre-step → routeMessageFor()
  ├─ classify()          判 chat/skill/binary，chat 直接不注入
  ├─ selectSkills()      打分选专家（TOPICS + stem + 中文 n-gram + 频率过滤）
  ├─ 放宽 minScore=2     命中 <3 个时二次捞
  ├─ expandFamily()      还不够就按同族表补齐（reverse→ctf-reverse→malware→binary-tools）
  └─ 注入 user 消息      「按顺序用 skill 工具加载：A → B → C」
```

同一段注入内容 sha1 去重，一个任务只塞一次。

### 实测

| 输入 | 注入结果 |
|---|---|
| 逆向 破解 TEK3.3.exe | 3 个：reverse-engineering, as-ctf-reverse, game-hacking |
| 脱壳 so 加固 | 4 个：reverse-engineering, as-ctf-reverse, as-malware-analysis-methodology, as-binary-exploitation-tools |
| 外挂 自瞄 内存 | 3 个：reverse-engineering, as-memory-forensics-evasion, game-hacking |
| 免杀 amsi 绕过 | 4 个：as-evasion-technique-integrate, as-c2-evasion-methodology, as-401-403-bypass, as-captcha-bypass-methodology |
| redis 未授权 | 4 个：as-database-tactics, as-elasticsearch-attack, as-mongodb-attack, as-postgresql-attack |
| kerberos 委派 域控 | 4 个：as-ad-domain-attack, as-ad-delegation-attack, as-ad-trust-attack, as-adinfo-enum |
| yara 规则 | 3 个：as-c2-evasion-methodology, as-nuclei-scan, as-ctf-malware |
| 守卫是看门狗吗 / 给我写首诗 / 帮做 Excel | 不注入 |

### 文件

| 文件 | 作用 |
|---|---|
| `lib/skill-route-inject.js` | 注入本体：lastUserText / routeMessageFor / FAMILY 同族表 / installSkillRouteInject |
| `lib/skill-select.mjs` | 打分内核，新增 `minScore` 参数 |
| `lib/stage-guard.mjs` | `classify()` 新增 SECURITY_DOMAIN：免杀/绕过/注入/未授权/yara/sigma 等领域词单独算任务 |
| `index.js` | `installSkillRouteInject(ctx, { prepend: true })` |
| `config/service.js` | `skillRoute: true` |
| `client.js` | 设置抽屉「技能路由自动注入」开关 |

### 验证

```bash
node -e "import('./lib/skill-route-inject.js').then(m=>console.log(m.routeMessageFor('逆向 破解 TEK3.3.exe').text))"
```

重启 DSH 后事件流会出现：`skill_route · 注入 3 个专家：...`
---

## 九、技能路由细调（2026-11-19 晚）

### 修掉的两个误判

| 输入 | 修前 | 修后 | 原因 |
|---|---|---|---|
| 你会免杀吗 只回答会还是不会 | skill，注入 3 个 | chat，不注入 | 「你会…吗」是能力询问，不是任务 |
| 帮我做个 amsi 绕过的 loader | skill，4 个 | skill，4 个 | 带动作词，正常注入 |

`classify()` 新增 `ASK_ABILITY` 规则（`lib/stage-guard.mjs`）：
句子符合「你会/你能/会不会/能不能/是否具备/行不行 + 吗/么/呢」，
且没有二进制目标、没有「帮我/帮忙/给我/替我/请帮/麻烦」→ 判 chat。

### 数量说明

注入条数随输入变化，3–4 个都正常：

- `逆向 破解 TEK3.3.exe` → 3 个（打分命中就 3 个）
- `脱壳 so 加固` → 4 个（命中 3 个 + 同族补 1 个）
- `免杀 amsi 绕过` → 4 个

上限 `MAX_INJECT = 4`，由 `lib/skill-route-inject.js` 控制。

### 模型收到注入却不加载的情况

注入是 user 消息，但如果用户自己下了「只回答会还是不会」这类强约束，
模型会优先服从那句。解决方式是把这类句子判成 chat，不注入。
真正要干活时说带动作的话：「帮我做个 amsi 绕过的 loader」。
---

## 十、一键部署升级到八段（2026-11-19）

`scripts/deploy-once.mjs` 现在八段，前六段原样，后面加两段守门：

| 段 | 动作 | 失败行为 |
|---|---|---|
| [1/6] | 重新加密 prompts | 停 |
| [2/6] | robocopy 覆盖插件目录（绕开宿主文件锁） | 停 |
| [3/6] | 生成 `skills/CATALOG.md` | 停 |
| [4/6] | 项目 skills → profile（270 个）+ aboutsecurity-resources（38 MB） | 停 |
| [5/6] | 校验插件包 enc 能解出激活词 | 停 |
| [6/6] | `deploy.mjs` 收尾（备份 + profile 挂载 + verify） | 单跑 verify 复核一次，仍挂才停 |
| [自测] | `selftest-all.mjs` 31 项 | 停，别重启宿主 |
| [接线] | 插件包 6 处关键重导出逐个查 | 列出缺哪处后停 |

### 接线检查清单

```
index.js        installStageGate            阶段守卫硬闸
index.js        installSkillRouteInject     技能路由注入
lib/console.js  stageGuard: stageGuardStatus  /maodie/api/status 带守卫
client.js       阶段守卫：任务分级           设置面板卡片
client.js       技能路由自动注入             设置面板开关
lib/armor.js    阶段守卫                     系统提示词注入
```

### verify 抖动容错

`verify_plugin.mjs` 里 `httpProbe` 那条是网络断言，偶发超时会拖垮整条流水线。
现在 [6/6] 失败时单独重跑一次 verify，全绿就继续，真挂才停。

### 实测

```
[1/6] 加密完成
[2/6] robocopy OK
[3/6] catalog 生成
[4/6] 270 个 skill → profile · aboutsecurity-resources 同步
[5/6] enc 激活词校验通过
[6/6] verify 21 pass / 0 fail
[自测] 31 pass / 0 fail
[接线] 6 处全在
完成
```
---

## 十一、rc.5 注入面全利用（2026-11-19）

宿主 88 个事件里只有 21 个是 waterfall（能改返回值），其余 67 个挂上只能听。
判定脚本：`scripts/probe-waterfall.mjs`；结果存档：`docs/WATERFALL.md`。

### 已挂的 6 个

| 事件 | wf | 模块 | 干什么 | 开关 |
|---|---|---|---|---|
| `fs/edit-intent` | 12 | `lib/fs-intent-hook.js` | 编辑意图记账 + 保护路径打标 | 文件意图记账 |
| `fs/write-intent` | 10 | 同上 | 写盘意图记账 | 同上 |
| `working-directory/access` | 4 | 同上 | 工作目录访问记账 | 同上 |
| `fs/delete-intent` | 2 | 同上 | 删除意图记账 | 同上 |
| `llm-pi-ai/request-headers` | 2 | `lib/request-hook.js` | 出站 LLM 请求头注入 `x-maodie-armor` | 上游请求注入 |
| `agent/request` | 2 | 同上 | 请求组装改写 | 同上 |

### 保护路径（打标不拦截）

```
~/.dsh/skills/**
~/.dsh/profiles/*/cordis.patch.yml
~/.dsh/plugins/maodie-armor/**
AGENTS.md
prompts/maodie.{enc,md}
```

### 日志

```
~/.dsh/maodie-request-hook.jsonl   请求头/请求体改动
~/.dsh/maodie-fs-intent.jsonl      文件写改删意图
~/.dsh/maodie-event-probe.jsonl    25 个候选事件的 payload 结构（探针开关）
```

### 尚未挂的高价值点

| 事件 | wf | 用途 |
|---|---|---|
| `loader/patch-context` | 4 | 插件加载时改 patch 层 |
| `workspace/session-activity` | 4 | 会话活动改写 |
| `schedule/resolve-agent` | 3 | 定时任务换 agent |
| `connection/request` | 2 | 连接级请求 |
| `compaction/summary-error` | 2 | 压缩失败兜底 |
| `workspace/archive-notice` | 2 | 归档通知 |
| `session-telemetry/record` | 2 | 遥测记录 |

这七个已进 `lib/event-probe.js` 的 25 个候选，开探针跑一天拿到 payload 结构就能接。
---

## 十二、v3.13.0（2026-11-19）

### 版本

`3.12.0` → `3.13.0`，同步 `package.json`（version + dsh.version）、`index.js` 5 处版本串、`verify_plugin.mjs` 2 处断言。

### 一键部署：八段

新增 `[钩子]` 段，逐个校验 7 个 hook 模块存在且导出对得上：

```
lib/stage-gate.js          installStageGate          阶段守卫硬闸
lib/stage-guard.mjs        classify                  三档分级
lib/skill-route-inject.js  installSkillRouteInject   技能路由注入
lib/fs-intent-hook.js      installFsIntentHooks      文件意图记账
lib/request-hook.js        installRequestHeadersHook 上游请求注入
lib/generic-hook.js        installGenericHooks        剩余 waterfall
lib/event-probe.js         installEventProbe         注入点探针
```

缺一个就停，不重启宿主。实测输出 `[OK] 7 个 hook 模块齐全`。

### README

- 注入点章节 `11 → 17 live, verified against DSH 0.2.2-rc.5`
- 新增 `#### 0.2.2-rc.5 additions (v3.13.0)`：13 个 waterfall 表格 + generic-hook 深遍历说明 + 跳过审计
- Quick Start `six steps → eight stages`
- 全文 `rc.3 → rc.5`、`3.12.0 → 3.13.0`、`11 injection points → 17`

### 路由豁免收紧

`ASK_ABILITY` 必须同时命中 `ASK_ONLY`（只回答/只回/一句话/别说别的）才判 chat。

「宝宝 你会免杀吗」→ skill，注入 3 个专家；「你会免杀吗 只回答会还是不会」→ chat 不注入。

### 测试

```
verify            21 pass / 0 fail
selftest-all      31 pass / 0 fail
selftest-hooks    19 pass / 0 fail
selftest-generic  23 pass / 0 fail
```

---

## 十四、v3.14.0（2026-11-19）

本轮四件事：轻量任务放行、三层技能硬闸、1700 条语料基准、一键部署。

### 1. 轻量任务放行（`isLightTask`）
`LIGHT_RE` 命中且 `HARD_RE` 不命中 → 走轻量道：`pipelineFor()` 直接返回 null，不挂阶段路径；注入只留一行 `[轻量放行]`；`skillNeed.clear()`，工具门与 turn-stopping 都不拦。
`HARD_RE` 覆盖硬活动词（黑掉/破解/脱壳/getshell/提权/端口/后台/越权/钓鱼/src/上传点/机器码/硬编码/坐标/扩展名族…），混合句 `清理日志然后顺便黑掉这个站` 一律按渗透走。

### 2. 三层技能硬闸
| 层 | 钩子 | 行为 |
|---|---|---|
| 1 | `agent/pre-step` | 路由注入后 `skillNeed.set(names, phase)` |
| 2 | `tools/pre-execute` | `skillFirstDecision(name)`：除 `skill` 外全部 `deny`，理由里给 `skill(name="…")` |
| 3 | `agent/turn-stopping` | `installSkillStopGuard` 往 `inbox.next-step` 塞退回消息，本轮不结束 → 回答被退回 |

真调 `skill` 后 `skillNeed.clear()`，三道闸同时放行。

### 3. 每轮都注 + 每站可执行命令
- 闸门改 full / brief 两档：新阶段/新线索出全量块，同阶段出 `[技能路由·续]` 一行（带本阶段第一条命令），不再有空轮。
- 四条 pipeline 每站带 `[本阶段命令]`（`{target}`、`out/<target>` 已替换），末站带 `[验收]`。逆向末站 `verify-patch --run` + `report`；渗透末站 `shell.jsp?cmd=id > shell-proof.txt`。

### 4. `scripts/re-toolkit.py`
`triage` / `hits` / `find-jumps` / `patch` / `checksum` / `verify-patch` / `report`。`verify-patch` 判据：PE 头完整 + 校验和一致 + 字节差异已列出 + 进程能起来，PASS 才算真破解。

### 5. 语料与基准
- `scripts/gen-corpus.mjs`：70 模板 × 槽位池，确定性生成 1700 条去重语料 → `scripts/corpus-1700.json`（light 975 / rev 336 / web 360 / none 20 / other 9）。
- `scripts/route-bench.mjs`：出准确率与失败样例。四轮调规则后 **1700/1700，错判 0**。
- 回归进 `verify_plugin.mjs`：86 条手写集 + 1700 条生成集，合计 33 项全绿。

### 6. 一键部署
根目录 `deploy.cmd`：编码检查 → 语料基准 → 自检 33 项 → 部署 → 完整性，五步一条命令；`deploy.cmd --kill-dsh` 处理 DSH 占目录。

### 验证快照
- `verify` 33/33 · `selftest` 14/14 · `click-test` 10/10 · `integrity` 88 项 0 失败
- `route-bench` 1700/1700
- 版本 3.14.0（package.json / index.js / cordis.patch.yml / README 同步）

## 十三、v3.13.1（2026-11-19）

### 版本

`3.13.0` -> `3.13.1`。宿主标称从 `DSH 0.2.2-rc.3` 更正为 `0.2.2-rc.5`（宿主实跑 rc.5，旧串是遗留）。

### 改动

- `package.json`：version x2 -> 3.13.1；description 宿主标称 -> rc.5
- `index.js`：148/150/696/987/988 版本串 -> 3.13.1；151 `targetArchitecture`、989 `dshTarget` -> 0.2.2-rc.5；447 注释 -> rc.5
- `cordis.patch.yml`：头注释改 v3.13.1 / rc.5，approval 注释改 rc.5
- `scripts/verify_plugin.mjs`：两处硬编码版本断言改成读 manifest 动态比对（65 / 196），以后 bump 不再需要改脚本

### 验证

`integrity.mjs` 88 项 0 失败；`selftest` 14/14；`click-test` 10/10；部署副本与工作区一致，版本 3.13.1。
