# DSH 0.2.2-rc.5 扩展点普查

生成：2026-11-19 14:10  宿主 asar 199.4 MB

## 项目已用（11 个）

```
  agent/assistant-stream   ← lib\event-probe.js
  agent/pre-step   ← lib\compact-anchor.js, lib\skill-route-inject.js, lib\watchdog.js
  agent/request   ← lib\event-probe.js
  agent/request-error   ← lib\hooks022.js, scripts\integrity.mjs, scripts\test-hooks022.mjs
  agent/turn-stopping   ← lib\event-probe.js
  approval/request   ← lib\approval.js, scripts\integrity.mjs, scripts\verify_plugin.mjs
  compaction/summary   ← lib\compact-anchor.js, scripts\test-compact-anchor.mjs
  llm/retry   ← lib\event-probe.js
  llm/retry-started   ← lib\event-probe.js
  llm/stream   ← lib\hooks022.js
  model/selection   ← lib\event-probe.js
  sandbox/mode   ← index.js, lib\approval.js
  session/event   ← lib\compact-anchor.js, scripts\test-compact-anchor.mjs, scripts\verify_plugin.mjs
  session/title-llm-request   ← lib\event-probe.js
```

## 宿主事件名全表（195 个，按出现频次）

```
533        tool/result
436        turn/end
323        tool/call
299        turn/start
217        step/start
201  已用  session/event
195        step/end
176        session/end-seed
146        agent/inbox/spliced
141  已用  llm/retry
139  已用  agent/pre-step
136        session/title
129        tool/ptc-dispatch
118  已用  sandbox/mode
109        subagent/descriptor
107        tool/ptc-dispatch-start
105        agent/created
97  已用  tools/list
97  已用  session/title-llm-request
95        session/prompt
94  已用  llm/retry-started
92        approval/policy
87        session/created
86        tools/result
81        subagent/catalog
78        workspace/changes
70        approval/asked
70        approval/decided
69        agent/disposed
69        tools/execute
68  已用  tools/pre-execute
68        session/not-found
63        session/list
63  已用  llm/stream
62  已用  tools/post-execute
61  已用  model/selection
61        session/disposed
59        session/cancel
58        session/flush
57        tools/call
54        subagent/model-selection-policy
54        workspace/session-activity
48        workspace/session-stop
46        llm/adapters-updated
43        session/update
42  已用  approval/request
42  已用  agent/request-error
39        session/new
39        session/fork
38        agent/error
38        agent/status
37        tool/code-dispatch
36  已用  agent/assistant-stream
35  已用  agent/request
34        session/attachment-invalid
34        subagent/end
34        tool/code-dispatch-start
33        workspace/session-active
32  已用  user-questions/request
31        session/load
31        session/resume
30        workflow/end
29        subagent/start
28  已用  agent/turn-stopping
28        subagent/delivery-unavailable
27  已用  system-prompt/assemble
27        subagent/attachment-invalid
26        workflow/agent-end
26        workflow/agent-start
25        agent/inbox/claimed
24        agent/inbox/inserted
24        tools/ptc-dispatch-log
24        workflow/log
24        workflow/phase
23        session/agent-busy
22        session/control
22        session/wait
22        llm/models-updated
20        session/close
20        session/follow
19        subagent/unauthorized
19        llm/model-discovery-rejected
19        workflow/start
17        agent/inbox/discarded
17        tools/change
17        workspace/follow
17        system-prompt/change
16        session/delete
16        subagent/provider-removed
16        subagent/provider-added
15        session/create
15        session/writer-held
15        subagent/invalid-time-zone
15        workspace/session-archived
15        workspace/session-unarchiving
15        session/query
14        session/rename
14        session/queue-item-not-found
13        session/page
13        session/projections
13        session/model-unavailable
13        subagent/not-resumable
11        session/attachment
11        session/workspace-attach-failed
11        session/wait-timeout
10        session/steer-unavailable
9        session/events
9        session/search
9        session/state
9        session/migration-required
9        workspace/not-found
9        session/working-directory/get
8        subagent/catalog-diagnostic
8        subagent/not-found
8        session/projection
7        workspace/delete
7        workspace/rename
7        session/conflict
7        session/provider-models-unavailable
7        session/fork-unavailable
7        session/invalid-time-zone
7        workspace/archive-notice
7        workspace/archive-followup-failed
7        workspace/archive-followup-settled
7        session/working-directory/set
6        tools/memory/node
5        workspace/create
5        session/provider-credentials-unavailable
5        session/title-invalid
5        session/projections-unavailable
5        session/observation-ended
5        workspace/invalid-path
5        workspace/name-conflict
5        workspace/move-invalid
5        message/disposition-notification
5        message/global
5        message/global-delivery-status
5        message/global-disposition-notification
5        message/global-headers
5        message/rfc822
5        model/gltf-binary
5        model/iges
5        model/jt
5        model/mesh
5        model/mtl
5        model/obj
5        model/prc
5        model/step
5        model/stl
5        model/u3d
5        model/vrml
5        model/x3d-vrml
5        compact/start
5        compact/summary
5        compact/end
5        compact/prune
4        tools/agent-toolset/node
4        client/connection
2        session/prompt-rejected
2        session/prepare
2        plugin/status
2        llm/llm
2        workspace/configuration
2        client/ui-sidebar-right
2        client/ui-dockkit
2        client/resources
2        client/ui-sidebar-documentpreview
2        client/ui-sidebar-files
2        client/ui-sidebar-browser
2        client/ui-session
2        client/ui-workspace
2        client/ui-conversation
2        client/ui-slots
2        client/ui-renderer
2        client/ui-layout
2        client/store
1        model/vnd-dwf
1        message/example
1        model/example
1        message/bhttp
1        message/cpim
1        message/delivery-status
1        message/external-body
1        message/feedback-report
1        message/http
1        message/mls
1        message/news
1        message/ohttp-req
1        message/ohttp-res
1        message/partial
1        message/s-http
1        message/sip
1        message/sipfrag
1        message/tracking-status
1        model/e57
```

## 高价值未用候选

| 事件 | 频次 | 推测能力 |
|---|---|---|
| agent/turn-stopping | 28 | 每轮停止边界，纠偏最准的位置 |
| llm/retry | 141 | 重试链，拒绝后重发可改写请求 |
| llm/retry-started | 94 | 重试开始，能换模型/换消息 |
| agent/request | 35 | 请求组装前 |
| model/selection | 61 | 强制换模型 |
| subagent/model-selection-policy | 54 | 子代理模型策略 |
| tool/ptc-dispatch | 129 | 工具派发前 |
| tool/code-dispatch | 37 | 代码工具派发 |
| session/title-llm-request | 97 | 标题请求 |
| workspace/changes | 78 | 工作区变更 |

## 探针

```
node scripts/probe-ext.mjs                    # 重新普查
node scripts/serve-test.mjs                   # 起测试实例
设置抽屉 → 注入点探针 → 开 → 重启宿主
type %USERPROFILE%\.dsh\maodie-event-probe.jsonl
```