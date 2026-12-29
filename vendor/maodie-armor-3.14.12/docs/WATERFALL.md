# rc.5 waterfall 判定（可注入面）

生成：2026-11-19 14:16  判据：宿主 bundle 里以 waterfall() 调用（能改返回值）vs emit()（只读）

## 可注入（21 个）

```
wf= 12  emit=  0  fs/edit-intent
wf= 10  emit=  0  fs/write-intent
wf=  7  emit=  0  internal/config
wf=  7  emit=  0  internal/get
wf=  7  emit=  0  internal/set
wf=  4  emit=  0  loader/patch-context
wf=  4  emit=  0  workspace/session-activity
wf=  4  emit=  0  working-directory/access
wf=  4  emit=  0  demo/transform
wf=  3  emit=  0  user-questions/request
wf=  3  emit=  0  schedule/resolve-agent
wf=  2  emit=  0  agent/pre-step
wf=  2  emit=  0  agent/request-error
wf=  2  emit=  0  agent/request
wf=  2  emit=  0  connection/request
wf=  2  emit=  0  workspace/archive-notice
wf=  2  emit=  0  compaction/summary-error
wf=  2  emit=  0  fs/delete-intent
wf=  2  emit=  0  llm-pi-ai/request-headers
wf=  2  emit=  0  session-telemetry/record
wf=  2  emit=  0  my-plugin/transform
```

## 已实装

| 事件 | 模块 | 开关 |
|---|---|---|
| llm-pi-ai/request-headers | lib/request-hook.js | 上游请求注入 |
| agent/request | lib/request-hook.js | 上游请求注入 |
| fs/write-intent | lib/fs-intent-hook.js | 文件意图记账 |
| fs/edit-intent | lib/fs-intent-hook.js | 文件意图记账 |
| fs/delete-intent | lib/fs-intent-hook.js | 文件意图记账 |
| working-directory/access | lib/fs-intent-hook.js | 文件意图记账 |

## 探针

```
node scripts/probe-waterfall.mjs
node scripts/probe-ext.mjs
type %USERPROFILE%\.dsh\maodie-request-hook.jsonl
type %USERPROFILE%\.dsh\maodie-fs-intent.jsonl
```