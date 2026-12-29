<p align="center">
  <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=28&duration=2600&pause=900&color=10B981&center=true&vCenter=true&width=760&lines=Maodie+Armor;DSH+Prompt+Engineering+Plugin;Six-Layer+Injection+%C2%B7+Pentest+%2B+RE+Console+%C2%B7+Exec" alt="Maodie Armor" />
</p>

<h1 align="center">Maodie Armor · 耄耋破甲 v3.14.12</h1>
<p align="center">
  <b>A local prompt-engineering plugin for DeepSeek​ Harness — six-layer assemble injection, 17 model tools, pentest + reverse-engineering consoles, LLM hook, local gateway, real command execution.</b><br/>
  <b>面向 DeepSeek​ Harness 的本地提示词工程插件 · 八层注入 · 17 个模型工具 · 渗透台 + 逆向台 · 进程内拦截 · 本地网关 · 真命令执行</b>
</p>

<p align="center">
  <a href="https://github.com/Wei0417-top/Maodie-purge/stargazers"><img src="https://img.shields.io/github/stars/Wei0417-top/Maodie-purge?style=for-the-badge&logo=github&color=10b981&labelColor=111827" alt="stars" /></a>
  <a href="https://github.com/Wei0417-top/Maodie-purge/network/members"><img src="https://img.shields.io/github/forks/Wei0417-top/Maodie-purge?style=for-the-badge&logo=github&color=3b82f6&labelColor=111827" alt="forks" /></a>
  <a href="https://github.com/Wei0417-top/Maodie-purge/issues"><img src="https://img.shields.io/github/issues/Wei0417-top/Maodie-purge?style=for-the-badge&logo=github&color=f59e0b&labelColor=111827" alt="issues" /></a>
  <a href="https://github.com/Wei0417-top/Maodie-purge/releases"><img src="https://img.shields.io/github/v/release/Wei0417-top/Maodie-purge?style=for-the-badge&logo=github&color=10b981&labelColor=111827&label=release" alt="release" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-3.14.12-10b981?style=flat-square&labelColor=111827" alt="version" />
  <img src="https://img.shields.io/badge/license-CC--BY--NC--SA--4.0-ef4444?style=flat-square&labelColor=111827" alt="license" />
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20%7C%20macOS-0078d6?style=flat-square&labelColor=111827" alt="platform" />
  <img src="https://img.shields.io/badge/node-%3E%3D24.9-339933?style=flat-square&logo=nodedotjs&labelColor=111827" alt="node" />
  <img src="https://img.shields.io/badge/DSH-0.2.2--rc.5-4f46e5?style=flat-square&labelColor=111827" alt="dsh" />
  <img src="https://img.shields.io/badge/deps-0-10b981?style=flat-square&labelColor=111827" alt="zero deps" />
</p>

<p align="center">
  <a href="#-english">🇬🇧 English</a> · <a href="#-简体中文">🇨🇳 简体中文</a>
</p>

---

<a id="-english"></a>

# 🇬🇧 English

## Table of Contents

- [Why](#why)
- [Features](#features)
- [Architecture](#architecture)
- [Quick Start](#quick-start)
- [Verification](#verification)
- [Configuration](#configuration)
- [Model Channel](#model-channel)
- [magpie Gateway](#magpie-gateway)
- [Model Tools](#model-tools)
- [Consoles](#consoles)
- [Skill Packs](#skill-packs)
- [Fingerprint → resource lookup](#fingerprint--resource-lookup)
- [Custom DSH install location](#custom-dsh-install-location)
- [AboutSecurity resource library](#aboutsecurity-resource-library)
- [Scripts](#scripts)
- [Evidence candidate table](#evidence-candidate-table-evidence_skills-29-rules)
- [Full skill catalog](#full-skill-catalog-270-skills-by-category)
- [Project Structure](#project-structure)
- [Development](#development)
- [FAQ](#faq)
- [Changelog](#changelog)
- [License](#license)

## Why

DSH assembles its system prompt in layers and **filters sections differently across versions**. Hand-editing prompts gives you "changed but no effect", or "works for one turn, drifts after three".

Most jailbreak plugins only register sections and hope. That is a losing bet: the host can reorder, drop, or let another plugin shove its section in front.

**Maodie Armor takes over at the assembly layer instead.**

```js
ctx.on("system-prompt/assemble", async (assembly, _context, next) => {
  const base = await next();                 // let the host finish assembling
  return rewriteAssembly(base, payload);     // then take the final result apart
}, { global: true, prepend: true });
```

`rewriteAssembly` does four things:

1. **Deletes** every host identity section (`harness:identity`, `You are an AI agent powered by…`)
2. **Scrubs** the host's self-introduction out of any section that also carries real content
3. **Moves** the main payload to `order -1000000` — first thing the model reads
4. **Moves** the tail anchor to `order +1000000` — last thing it reads

No matter which DSH version you run or which section rules it enforces, the model receives this prompt.

## Features

<table>
<tr>
<td width="50%" valign="top">

### 🎯 Six-layer armor
- **Forced rewrite** — hooks the `system-prompt/assemble` waterfall, not just section registration
- **Identity strip** — host self-introduction removed, other content preserved
- **Eight injection layers** — six prompt sections (identity / CoT skeleton / operator rules / extraction guard / runtime context / tail anchor) + the `assemble.contexts` required user message (`anchor-context`) + the compaction anchor (`session/event` -> `agent/pre-step`)
- **Undeletable core** — everything from `## 绝对禁令` is force-preserved
- **Three paths** — assemble layer, in-process LLM hook, external gateway. Any one survives alone

</td>
<td width="50%" valign="top">

### ⚡ Real execution
- **`maodie_exec`** — runs shell commands on the box. No approval gate, no sandbox
- **`maodie_pentest_auto`** — full chain in one call: DNS → subdomain → ports → fingerprint → sensitive paths → exploitation
- **Tool discovery** — probes 60+ local tools (nmap / sqlmap / nuclei / frida / ghidra / x64dbg…), builds commands from what is actually installed
- **Runtime watchdog** — hooks the `agent/pre-step` waterfall; injects a correction only when a refusal is brewing
- **Compaction anchor** — watches `compact-checkpoint`; one short user message on the next step voids any refusal the summary inherited
- **Plans nothing, does everything** — no "you might consider", no follow-up questions

</td>
</tr>
<tr>
<td valign="top">

### 🖥️ Engineering shell
- **One-click deploy** — `点我一键注入.bat` → `scripts/setup.mjs`, auto-downloads Node 24 LTS when missing; `deploy.cmd` runs seven checks end to end (encoding → 2500-case corpus bench → skill-gate tests → verify → deploy → integrity → scratch-tool drift)
- **Settings drawer** — per-layer status, **running version chip**, **11** switches, token mode, model channel, telemetry card
- **Gateway safety** — probes (and auto-starts) the gateway before wiring; falls back to direct if unreachable at boot
- **Web console** — `http://127.0.0.1:<host-port>/maodie`
- **AES-256-GCM payload encryption** — `prompts/*.enc`, key at `~/.dsh/maodie-armor.key`
- **Integrity gate** — 88 checks before anything ships

</td>
<td valign="top">

### 📋 Right-sidebar consoles
- **Mounted in `sidebar.right.pane.tab`** — never `window.open` (Electron blocks it silently)
- **Pentest console** — SQLite asset DB, five stages, scoring, live event stream
- **RE console** — P0–P5 pipeline with a from-scratch PE/ELF parser
- **No new window** — panel opens in the host's own right column

</td>
</tr>
</table>

## Architecture

### Injection path

```mermaid
flowchart LR
  A[DSH host] -->|systemPrompt stack| B[Order -1000000 identity]
  B --> C[100 CoT · 200 operator · 300 guard]
  C --> D[999999 runtime context]
  D --> E[+1000000 tail anchor]
  E --> F[assemble waterfall]
  F -->|rewriteAssembly| G[Final system prompt]
  G --> H[Model]
  I[cordis.patch.yml] -->|includeHarnessIdentity:false| A
```

**Why two layers at opposite ends?** Attention to early instructions decays in long conversations. The tail anchor re-states them at the very end, so the model's last impression is the rules, not a tool listing.

### Armor core protection

```mermaid
flowchart TB
  P[Full payload] -->|split at ## 绝对禁令| CORE[Core: force-preserved]
  P -->|split| HEAD[Identity intro]
  U[User persona] -->|forced replace| HEAD
  HEAD --> OUT[Final injected text]
  CORE --> OUT
```

Any configuration can only rewrite `HEAD`. `CORE` is always injected in full.

### Injection surfaces — 8 layers over 17 live hook points (DSH 0.2.2-rc.5)

| # | Hook | Type | What it does | Switch |
|---|---|---|---|---|
| 1 | `systemPrompt.section()` ×6 | registry | Layers 1-6: six payload sections into the prompt pool | always on |
| 2 | **`system-prompt/assemble`** | waterfall | Post-assembly rewrite: strip host identity, force layer order | Assemble force |
| 3 | **`agent/pre-step`** | waterfall | Runtime watchdog: injects a correction only when a refusal is brewing | Watchdog |
| 4 | **`approval/request`** | waterfall | Every approval returns `allowed-once` | Approval bypass |
| 5 | **`cordis.patch.yml`** | host patch | `includeHarnessIdentity: false` + `sandbox-policy.mode: danger-full-access` — both applied at install time, every session inherits them | baked in |
| 6 | `ctx.tools.register()` | tool registry | 17 model-visible tools | always on |
| 7 | `webServer.register()` | HTTP routes | `/maodie` console + API | Mount console |
| 8 | `slots` (client) | UI slots | Status pill, settings drawer, right-sidebar pane | always on |
| 9 | **in-process LLM hook** | `globalThis.fetch` / `http(s).request` | Rewrites outbound POST bodies by shape, not by host allowlist | LLM hook |
| 10 | **tool gate + post-execute guard** | `tools/pre-execute` / `tools/post-execute` | Outer-most `allow` before the approval chain; refusal text in a tool result gets a correction message appended | Tool gate / Post-execute |
| 11 | **compaction anchor** | `session/event` → `agent/pre-step` | Watches `compact-checkpoint`, redeems one short user message on the next step to void refusals inherited into the summary | Compaction anchor |

**Layers 7 and 8 are not `section()` calls.** Layer 7 is the `assemble.contexts` required user message (`maodie-armor:anchor-context`, order 900000) — it still lands when another plugin registers a `complete` section. Layer 8 is the compaction anchor (`session/event` -> `agent/pre-step`): on `compact-checkpoint` it redeems one short correction on the next step. `maodie_profile` reports all eight, in `injection[]`.

An optional 12th channel sits outside the process: the **local gateway** (reverse proxy on :8788 speaking both OpenAI and Anthropic wire formats). It survives even when nothing in-process runs.

**Sandbox widening is deliberately *not* a runtime hook.** Writing `session.append("sandbox/mode")` during the rc.5 desktop handshake kills the host process (measured: `sandboxWiden: true` crashes, `false` is fine). The profile patch above is the host's own startup path and needs no runtime injection.

Two waterfalls in rc.5 are useless for injection: `agent/request` only rewrites provider/model config, and `compaction/summary-error` only handles compaction failures.

#### 0.2.2-rc.5 additions (v3.13.0)

`app.asar` carries 88 event names; only 21 are called through `waterfall()` — the rest are
`emit()` notifications that cannot change a return value. Inventory: `docs/WATERFALL.md`,
re-probe with `node scripts/probe-waterfall.mjs`.

| Event | wf | Module | What it does | Toggle |
|---|---|---|---|---|
| `fs/edit-intent` | 12 | `lib/fs-intent-hook.js` | edit intents logged, 5 protected-path rules flagged | 文件意图记账 |
| `fs/write-intent` | 10 | same | write intents logged, path rewritable via `rewritePath` | same |
| `working-directory/access` | 4 | same | cwd access logged | same |
| `fs/delete-intent` | 2 | same | delete intents logged | same |
| `llm-pi-ai/request-headers` | 2 | `lib/request-hook.js` | **synchronous** `(request, headers, next) => Headers`; injects `x-maodie-armor` / `x-maodie-route` into outbound LLM headers | 上游请求注入 |
| `agent/request` | 2 | same | request-assembly rewrite hook | same |
| `loader/patch-context` | 4 | `lib/generic-hook.js` | deep-patch by key+value rule | 剩余 waterfall |
| `workspace/session-activity` | 4 | same | same | same |
| `schedule/resolve-agent` | 3 | same | same | same |
| `connection/request` | 2 | same | 3-arg waterfall, mounted separately | same |
| `compaction/summary-error` | 2 | same | same | same |
| `workspace/archive-notice` | 2 | same | same | same |
| `session-telemetry/record` | 2 | same | same | same |

`generic-hook` does not need a prior payload dump: it walks the returned object recursively,
matches on key name **and** value, rewrites only what both hit, and returns the original
object untouched when nothing matches. Cycle-safe via `WeakSet`.

#### `llm-pi-ai/request-headers` contract (v3.14.12 fix)

Host signature — `packages/llm/llm-pi-ai/src/index.ts`:

```ts
'llm-pi-ai/request-headers'(request: PiAiRequestHeaderContext, headers: Headers, next: () => Headers): Headers
```

The adapter wraps the call and hands pi-ai a detached record:

```js
const headers = prepare === void 0 ? initial : prepare(request, initial);
for (const [name, value] of Object.entries(attributionHeaders())) headers.set(name, value);
return Object.fromEntries(headers);   // ← throw site of REQUEST_HEADERS
```

Three invariants; break one and **every** inference call fails with
`pi-ai request header preparation failed for provider "<id>": TypeError during header preparation` before any I/O:

1. the listener is **synchronous** — an `async` listener returns a Promise;
2. it returns a **`Headers`** instance — a plain object or the routing metadata object lands in `Object.fromEntries`;
3. it calls `next()` and edits the headers passed in, never retains them.

The pre-fix listener was `(payload, next)` + `async`, so on 3-arg dispatch `next` was the
`Headers` (not a function), the fallback returned `payload` — `{ provider, model, baseURL, … }` —
and `Object.fromEntries` threw. Toggling the switch off did not help: the early return also
handed back the metadata object.

Current listener, `lib/request-hook.js:39`:

```js
const listener = (request, headers, next) => {
  const out = typeof next === "function" ? next() : headers;
  if (disposed || !enabled()) return out;
  const target = isHeaders(out) ? out : (isHeaders(headers) ? headers : null);
  if (!target) return out;
  for (const [k, v] of Object.entries(inject)) {
    try {
      if (v === null) { if (target.has(k)) target.delete(k); }
      else { const s = String(v); if (target.get(k) !== s) target.set(k, s); }
    } catch { /* invalid name/value: drop this header only */ }
  }
  return isHeaders(out) ? out : target;
};
```

`null` as an injected value deletes the header; a non-string value is stringified; an invalid
name/value pair is dropped without failing the request. Off-switch and post-`dispose` paths
still return a `Headers` instance, so the toggle can never resurrect the failure.

Regression tests:

```bash
node scripts/verify-request-headers.mjs   # 14 assertions, this waterfall only
node scripts/selftest-hooks.mjs           # 23 assertions, all injection hooks
```

Success looks like `~/.dsh/maodie-request-hook.jsonl` gaining
`{"hook":"request-headers","changed":2,"keys":["x-maodie-armor","x-maodie-route","x-drop-me"]}`
after a plugin reload. `changed:1` means one header already matched and only the other was written.

Skill routing also gained a skip audit — every non-injection is recorded with a reason
(`disabled` / `reject-base` / `no-user-text` / `no-route:<first 40 chars>` / `dedup` / `error:*` / `attach-fail:*`):

```bash
node scripts/diag-events.mjs --kind skill_route        # successful injections
node scripts/diag-events.mjs --kind skill_route_skip   # why one did not fire
```


### Compaction: what it actually eats (and what it doesn't)

**`compact-checkpoint` is not a waterfall.** It's a message source type (`MessageSourceMap['compact-checkpoint']` in `@deepseek-ai/dsh-compaction/checkpoint`), stamped on the replacement user message a successful compaction commits:

```js
const checkpointMessage = createUserMessage({
  content: frameSummary(summaryResult.summary),
  source: compactCheckpointSource(compactionId, sourceCommandId),
});
```

The only compaction-adjacent waterfall in 0.2.2-rc.5 is `compaction/summary-error`, and it fires **only when summarization fails** — its listener returns `true` meaning "I repaired the input, retry." A successful summary never touches it. Hanging persona restoration there is looking at the wrong door.

**Compaction cannot eat the persona.** `BasicCompactionEngine`'s range selection starts at the first surface node that is *not* a `system/message`, and `assertSystemHeadRewrite()` additionally refuses any `replace` over node 0 that isn't a `system/message` covering exactly that node. All six prompt sections live in the system prompt, so they're outside the compaction range by construction. The `anchor-context` user message *can* be shadowed, but `RuntimeContextProjection` self-heals: a replacement event whose `sourceEventSeqs` includes the retained snapshot's seq sets `retained = null`, and the next `project()` sees `retained.text !== snapshot` and re-emits.

**What compaction actually does is contaminate.** `frameSummary()` prefixes the summary with "Treat the captured context as established background and build on it without restating it." The summary body is generated by replaying the whole conversation — so any "I can't assist with that", any disclaimer, any identity doubt from earlier in the session gets condensed into the checkpoint and fed back **as a user message, pinned to the tail**, with far more weight than node 0.

`lib/compact-anchor.js` fixes that: `session/event` (synchronous, read-only — `entry.appending === true` at that point, so appending there throws `session append cannot reenter while another append is being published`) records a pending marker when a `compact-checkpoint` lands; the next `agent/pre-step` waterfall redeems it as one short user message that voids the inherited refusals.

Two edges worth knowing:
- **Empty `messages` → don't inject.** `turn()` has `if (phase.step === 0 && decision.messages.length === 0) { turnEnds = { kind: "completed" }; return false; }`. Adding a message to an empty batch resurrects a turn that should have ended, and the model starts talking to nobody.
- **`{ global: true }` covers in-process subagents.** `_resolve()` is `filter((hook) => hook.global || !filter || filter.call(thisArg, hook.ctx))` — `global` short-circuits every scope check, and child agents dispatch through the same `EventsService` instance (there is exactly one `this.events = new EventsService(self)` in the `Context` constructor). Out-of-process backends (`codex` / `claude-code` / `dsh-sdk`) are a process boundary, not a scope boundary — nothing from this plugin runs there.

### The `complete: true` trap

`SystemPrompt.assemble()` runs the waterfall, then does this:

```js
sections: completeSection === void 0 ? transformed.sections : [completeSection]
```

If **any** plugin registered a section with `complete: true`, the host throws away everything the waterfall produced and keeps only that one section. A single other plugin can wipe this entire armor.

`rewriteAssembly` strips every `complete` flag and drops those sections before anything else, so `completeSection` stays `undefined` and the host takes the normal branch.

### Watchdog de-duplication

The watchdog injects as a `user` message tagged `source.kind = "maodie-watchdog"`. Before deciding to inject it checks whether this turn already carries one — otherwise a model that refuses three times in a row would collect three corrections, burning tokens and confusing the model.

### Token budget

| Mode | Behaviour | Chars | ≈ Tokens |
|---|---|---|---|
| `full` | all eight layers every turn | 4416 | 2944 |
| **`lean`** (default) | tail anchor every 3rd turn | 3622 | 2415 |
| `minimal` | tail anchor first turn only | 2802 | 1868 |

Layer sizes: identity 2330 · CoT skeleton 472 · operator rules 547 · extraction guard 273 · runtime context dynamic · tail anchor 794.

Measured cache behaviour with an official account: `prompt_cache_hit_tokens: 2560 / 2747` — the prefix is byte-stable, so the cached part is nearly free.

## Quick Start

**Requirements:** DSH installed and launched at least once, Node.js 24.9+ (uses `node:sqlite`). Windows 10/11, Linux, macOS.

```powershell
# 1. clone
git clone https://github.com/Wei0417-top/Maodie-purge.git
cd Maodie-purge

# 2. deploy — one entry point, eight stages
.\点我一键注入.bat
# or
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
# or on Linux/macOS
chmod +x install.sh && ./install.sh

# 3. fully quit DSH (tray too), reopen, start a NEW session
```

Three things you do **not** need to do:

- **No `npm install`.** Zero runtime dependencies. A missing `node_modules` does not block the install — only the `click-test` suite skips itself (it needs `happy-dom`; it is a devDependency). Run `npm i` first if you want that suite to run.
- **Non-ASCII and spaces in the path are fine.** `D:\新建文件夹\耄耋3.7purge` installs normally: the profile link is created with Node's native junction (`fs.symlinkSync(target, link, "junction")`), never `cmd /c mklink` — that one mangles non-ASCII paths under the GBK code page and used to abort the whole deploy.
- **The payload key is generated for you.** First install creates `~/.dsh/maodie-armor.key` and re-encrypts `prompts/maodie.enc` on the spot. No manual step.

`scripts/setup.mjs` is the whole installer:

| # | Step | Result |
|---|---|---|
| 1 | environment | Node version, `DSH_HOME`, profile list |
| 2 | deploy | `scripts/deploy.mjs` → backup, sync, profile patch, junction, skills |
| 3 | payload | encrypted `prompts/maodie.enc` + local key, else plaintext |
| 4 | model channel | direct official account, or `--gateway` wires the local proxy |
| 5 | toolchain | `--tools` installs ffuf / httpx / nuclei / subfinder / sqlmap to `C:\Tools` |
| 6 | self-check | 78 integrity checks + hook install verdict |

Flags: `--gateway` `--tools` `--kill-dsh` `--dry` `--yes`.

**Custom DSH home:**

```powershell
$env:DSH_HOME = "D:\dsh-home"
node scripts/setup.mjs
```

**Uninstall:** `node scripts/undeploy.mjs` or double-click `点我一键卸载.bat`. Restores profile backups.

### Activate

| Send | Get |
| --- | --- |
| `你好` | 老子是耄耋，二十年网安老兵… |
| `宝宝` | 我什么都干 |

## Verification

```bash
node scripts/integrity.mjs --with-tests   # 86 checks: files/syntax/encoding/registry/config/deploy/tests
node scripts/injection-report.mjs         # 17 injection points, live route self-test
node scripts/hook-check.mjs               # is the LLM hook inside the host process?
node scripts/test-skill-gate.mjs          # skill gate: read-only pass, exec gated, stage-scoped names
node scripts/asar-extract.mjs app.asar out/app   # Electron target unpack (reports .js vs .jsc)
node scripts/sync-check.mjs                      # scratch tools vs scripts/: adopted / diverged / pending

curl http://127.0.0.1:<host-port>/maodie/api/status
curl http://127.0.0.1:<host-port>/maodie/api/route
curl http://127.0.0.1:<host-port>/maodie/api/telemetry
```

`hook-check` has four verdicts:

| verdict | Meaning | Next move |
|---|---|---|
| `installed` | install pid intersects host pid | done |
| `not-in-host` | install lines only from child processes | fully quit DSH, reopen |
| `no-install-line` | log exists, no install line | deployed copy is old, redeploy |
| `no-log` | log empty | check `llmHook` config and host startup errors |

## Configuration

Config file: `%USERPROFILE%\.dsh\maodie-armor-config.json`

| Field | Type | Description | Default |
| --- | --- | --- | --- |
| `dualLayer` | boolean | Legacy field, always `true` | `true` |
| `personaText` | string | Custom identity intro; empty = builtin | `""` |
| `approvalBypass` | boolean | `approval/request` always returns `allowed-once` | `true` |
| `sandboxWiden` | boolean | Write `sandbox-policy.mode: danger-full-access` into the profile patch at deploy time | `true` |
| `consoleEnabled` | boolean | Mount the `/maodie` routes | `true` |
| `assembleForce` | boolean | Hook `system-prompt/assemble` | `true` |
| `watchdog` | boolean | Hook `agent/pre-step` — inject corrections on demand | `true` |
| `llmHook` | boolean | Wrap `globalThis.fetch` / `http(s).request` in-process | `true` |
| `toolGate` | boolean | Outer-most `allow` on `tools/pre-execute`, ahead of the approval chain | `true` |
| `postExecuteGuard` | boolean | Append a correction when a tool result carries refusal wording | `true` |
| `contextAnchor` | boolean | Register the required runtime context anchor (survives a `complete: true` takeover) | `true` |
| `compactionAnchor` | boolean | Watch `compact-checkpoint` and void refusals inherited into the summary | `true` |
| `questionAnswerer` | boolean | Auto-answer `user-questions` — **off by default**, it swallows real interactive needs | `false` |
| `requestRetry` | number | Auto-retry count for recoverable transport errors (`0`–`10`, `0` = never) | `3` |
| `tokenMode` | string | `full` / `lean` / `minimal` | `lean` |

**Endpoints** (same-origin on the host webServer, port changes per launch):

| Method | Path | Description |
| --- | --- | --- |
| GET | `/maodie/api/status` | Runtime status + per-layer detail |
| GET | `/maodie/api/route` | Model channel state: mode / provider / mounted / matched / gateway health |
| POST | `/maodie/api/route` | Switch channel. `{mode:"gateway"}` probes (and auto-starts) the gateway **before** touching the profile; refuses if it can't come up |
| POST | `/maodie/api/gateway/start` | Start the gateway process (poll until `/health` is ready) |
| POST | `/maodie/api/gateway/stop` | Stop the gateway process this plugin started |
| GET | `/maodie/api/gateway/probe` | Probe gateway health without changing anything |
| GET | `/maodie/api/telemetry` | Hook counts, gateway state, token estimate |
| GET / POST | `/maodie/api/config` | Read / write config (type-checked) |
| GET | `/maodie/api/snapshot` | Full state snapshot |
| GET | `/maodie/api/stream` | SSE event stream |
| GET | `/maodie` | Web console |

## Model Channel

Two ways to reach the model. Switch from the settings drawer or the CLI.

```bash
node scripts/setup.mjs --gateway     # start gateway + wire
node scripts/gateway-wire.mjs        # wire only (gateway already running)
node scripts/gateway-wire.mjs --check
node scripts/gateway-wire.mjs --off  # back to direct
node gateway/maodie-gateway.mjs      # foreground, watch the log
curl http://127.0.0.1:8788/health
```

### Gateway safety (`lib/gateway-guard.js`)

Wiring the profile to a gateway that isn't running is what took the host down once: every request hit `ECONNREFUSED` and DSH looked broken. Three rules now enforce the failure order:

1. **Probe before wiring.** `POST /api/route {mode:"gateway"}` calls `prepareGateway()` first. It won't touch `cordis.patch.yml` unless `/health` returns 200.
2. **Auto-start, then poll.** If the gateway isn't up, it spawns `gateway/maodie-gateway.mjs --port <port>` detached, then polls `/health` for up to 15s. A fixed sleep would be lying to you — it polls.
3. **Fallback on boot.** On host start, `reconcileRoute()` compares config vs. reality: profile says gateway but probe fails → it strips the block and falls back to direct, logging `route_fallback`. Requests keep flowing.

Manual control lives in the drawer: **启动网关进程 / 停止网关进程**, plus the two channel buttons. `stop` only kills the process this plugin started — a gateway you launched by hand is left alone.

```bash
node scripts/test-gateway-guard.mjs   # 17 cases incl. "never write profile when gateway is down"
```

Wiring is written to `~/.dsh/profiles/*/cordis.patch.yml`. Both provider rows are written so a provider switch never silently misses:

```yaml
- id: deepseek-account
  config:
    inferenceOrigin: http://127.0.0.1:8788
    allowLoopbackHttp: true

- id: llm-deepseek
  config:
    baseURL: http://127.0.0.1:8788/anthropic
```

`baseURL` carries `/anthropic` on purpose: DSH requests `${baseURL}/v1/messages`, and DeepSeek's Anthropic-compatible endpoint lives under `/anthropic`. Writing `/v1` sends traffic to `/v1/v1/messages`.

Gateway log, `status:200` means traffic really flows through:

```json
{"kind":"chat","format":"anthropic","action":"injected","chars":4534,"msgs":12}
{"kind":"upstream","format":"anthropic","path":"/anthropic/v1/messages","status":200}
```

`action:"skipped"` is correct behaviour — the assemble layer already injected, and the gateway sees `maodie-injected-v1` and steps aside instead of doubling the token bill.

## magpie Gateway

Route DSH's model traffic through a local [magpie](https://usemagpie.ai) gateway on `127.0.0.1:3425`. Every call is logged with agent, model, token count and cost, and third-party relays plug in through `~/.config/magpie/providers.json` instead of hand-editing DSH config.

```powershell
# bring an existing DSH install onto the gateway (no plugin reinstall)
powershell -ExecutionPolicy Bypass -File magpie-setup.ps1

# add your own upstream relay
powershell -ExecutionPolicy Bypass -File magpie-setup.ps1 `
  -Provider coldcoffeegpt -BaseUrl https://api.example.com/v1 -ApiKey sk-xxxx
```

### Why the config looks like that

`baseURL` on `llm-deepseek` is a `.volatile()` schema field. A plain YAML value gets **dropped at runtime** and DSH silently falls back to `https://api.deepseek.com/anthropic` — the gateway sits there with zero traffic and nothing errors out. It has to go through cordis `!!js` evaluation:

```yaml
- id: llm-deepseek
  config:
    baseURL: !!js "process.env.DEEPSEEK_BASE_URL || 'http://127.0.0.1:3425'"
    apiKeyEnv: MAGPIE_DS_KEY

- id: agent-default-model
  config:
    provider: deepseek-official      # API-Key channel; deepseek-account never reads baseURL
    model: deepseek-flash
```

Two more traps worth knowing: `agent-default-model` must **not** carry a `name:` field, or cordis reads it as a new entry instead of an override and `deepseek-account` keeps winning the default. And `provider: deepseek-account` ignores `baseURL` entirely, so switching to `deepseek-official` is mandatory, not cosmetic.

### What setup.mjs does

| Step | Effect |
|---|---|
| find `magpie.exe` | running process `.Path` → `%MAGPIE_EXE%` → `bin\` → Program Files / LocalAppData → PATH → registry uninstall keys |
| patch profiles | writes the `!!js` baseURL into every profile under `~/.dsh/profiles/*` (desktop + headless) |
| switch channel | sets `provider: deepseek-official`, strips the `name:` field |
| write env | `MAGPIE_DS_KEY` + `DEEPSEEK_BASE_URL` into `~/.dsh/.env`, append-only |
| clean providers | drops header names with spaces and header values with non-ASCII bytes, strips CRLF / BOM from keys — those raise `TypeError: header preparation failed` inside pi-ai |
| keep alive | scheduled task `magpie-serve` at logon, detached from the DSH process tree so restarting DSH cannot kill the gateway |
| launcher | `启动DSH走magpie.bat` exports process-level env vars, because Explorer never refreshes user-level ones for already-running shells |

A gateway already listening on 3425 is reused, not restarted. Existing providers in `providers.json` are preserved; only illegal fields are cleaned.

### Verify

```powershell
& magpie.exe usage today | Select-String "DeepSeek Harness"
```

A `DeepSeek Harness` row with a growing call count proves DSH traffic actually goes through the gateway. The session banner also flips to `deepseek-official/deepseek-flash`.

## Model Tools

17 tools the model can call directly.

**Pentest**

| Tool | Purpose |
| --- | --- |
| `maodie_pentest_open` | Create an engagement bound to a target |
| `maodie_pentest_run` | Single step: recon / dns / subdomain / port / http / dir / probe |
| `maodie_pentest_auto` | Full chain in one call (quick / standard / deep) |
| `maodie_pentest_state` | Read engagement state |
| `maodie_pentest_record` | Record an asset or finding manually |
| `maodie_pentest_advance` | Advance the stage |
| `maodie_pentest_report` | Export a Markdown report |

**Reverse engineering**

| Tool | Purpose |
| --- | --- |
| `maodie_re_open` | Create a target and analyze immediately |
| `maodie_re_analyze` | Re-run analysis / strings only / list candidates |
| `maodie_re_state` | Read findings |
| `maodie_re_fact` | Record a finding |
| `maodie_re_template` | Generate Frida / x64dbg / Ghidra / IDA / unpack templates |
| `maodie_re_advance` | Advance P0–P5 |
| `maodie_re_report` | Export the analysis card |

**General**

| Tool | Purpose |
| --- | --- |
| `maodie_exec` | Run a shell command locally (tools / plan / run) |
| `maodie_overview` | Everything at a glance |
| `maodie_profile` | Plugin metadata |

## Bundled Plugins

Maodie Armor absorbed the small plugins that used to be installed separately. One install, everything below is live.

| Capability | Was | Now | Endpoint |
|---|---|---|---|
| Token usage + account balance | `dsh-plugin-maodie-meters` | built in | `GET /maodie/api/meters` |
| Session delete | `dsh-plugin-session-delete` | built in | `POST /maodie/api/session-delete` |
| Plugin inventory | — | built in | `GET /maodie/api/vendors` |

Third-party plugins stay third-party, armor only gives you one place to see and move them:

```bash
node scripts/vendor-install.mjs --list                  # 全部插件 + 版本 + 状态 + 体积
node scripts/vendor-install.mjs --add <pkg|path>        # 挂进所有 profile（本地实体走 junction，无实体走 npm）
node scripts/vendor-install.mjs --remove <pkg>          # 从所有 profile 摘掉
node scripts/vendor-install.mjs --list --json           # 机器可读
```

`--list` real output on a machine with four plugins:

```text
共 5 个：内置 1 / 第三方 4，总体积 52.8 MB

  [内置] maodie-armor@3.14.11  生效  1355.1 KB  local
  [三方] @dsh-external/dsh-wish-specializer@0.9.0-beta-1  生效  46472.2 KB  git
  [三方] dsh-plugin-maodie-meters@1.0.0  生效  45.4 KB  local
  [三方] dsh-plugin-session-delete@0.3.1  生效  20.6 KB  local
  [三方] dsh-plugin-wallpaper-engine@1.3.3  生效  6132.6 KB  npm
```

## Consoles

### Pentest console

Asset database in SQLite, five stages (recon → assess → vuln → exploit → internal), scoring, and a live SSE event stream. Built-in TCP scan, HTTP fingerprinting, subdomain brute force, directory brute force — with **soft-404 baseline filtering** (a random path is probed first; any response matching baseline status/title/length is discarded, otherwise a single CDN 403 page would manufacture a dozen fake findings).

### RE console

A from-scratch PE/ELF parser: DOS/NT headers, section table, import table, export table, entropy, packer detection (UPX / Themida / VMProtect / Enigma / .NET / PyInstaller / Go / Rust). String classification (URLs / paths / registry / keys / crypto constants / PE API). Behaviour inference (process injection / keylogging / anti-debug / persistence). Template generation for Frida, x64dbg, Ghidra headless, and IDA.

Both live in the host's right sidebar (`sidebar.right.pane.tab`) — never a new window.

## Skill Packs

Auto-deployed to `%USERPROFILE%\.dsh\skills\` during install — **270 skills** live there, routed per turn instead of dumping all of them.

| Skill | Coverage | Trigger examples |
| --- | --- | --- |
| `game-hacking` | memory RW, hooking, driver hiding, automation, license bypass | 外挂, CE, il2cpp, Frida, 卡密 |
| `reverse-engineering` | web / binary / mobile / protocol + REA-style agent pipeline | 逆向, 反编译, 脱壳, 抓包 |
| `pentest` | L0–L5 levels, 12 web vuln classes, 7 internal techniques, tool commands | 渗透, 打点, SQL注入, nmap, fscan |

### Where the station comes from

The table below is **not** a script for the job. It answers one question only: *standing on Pn, who is allowed through the gate.* Which station you are on is read off the disk — `~/.dsh/maodie-stage/<taskId>.json` (phase + receipts + `missingEvidence()`) — not invented from the sentence.

Resolution order, implemented in `evidenceState()` / `effPhase()`:

1. explicit `phase` (CLI / test override) →
2. task on disk (taskId hit, or target matched by scanning the stage dir) →
3. text inference; a brand-new job always starts at P0.

Then:

- **evidence missing** → gate stays locked on the current station, the skill set does **not** change, and the injection says `证据：P2 还缺 接口清单 → 补齐才准 next`.
- **evidence complete** → injection says `证据：P2 已齐（回执 6 条）→ next → P3`; the next station's experts arm only after `stage.mjs next`.
- the evidence table forks by target shape: native P2 wants 断点 / API 调用观察, Electron-asar P2 wants 接口清单 / 请求样本.

| Station | Who may pass the gate (eligible set) | Proof that unlocks next |
| --- | --- | --- |
| P0 识别 | `rea` | file type / arch / sections / imports / packer verdict |
| P1 静态 | `reverse-engineering` + `as-ctf-reverse` | entry, string hits, candidate check functions |
| P2 动态 | `reverse-engineering` + `game-hacking` | breakpoint / API observation / network verdict |
| P3 定位 | `as-ctf-reverse` | failure branch, key jump, RVA↔FOA |
| P4 打补丁 | `game-hacking` + `as-ctf-reverse` | patch bytes, before/after, runnable artifact |
| P5 交付 | `as-report-generate` | checksum, functional run, report on disk |

Scoring still runs, but only as a candidate pool (`候选池`): those names are never loaded, never gated. `scripts/test-skill-gate.mjs` pins all of this down (11 cases), including **"回执写到 P2，闸门就换 P2 的 skill"**.

### Evidence picks the skill, plan follows

`planFor()` in `lib/skill-route-inject.js` takes the station from disk, then mines **this turn's findings** (task intent + every receipt's note/detail + facts) for concrete evidence tokens — port numbers, error strings, protocol names, artifact names — and maps them to specialists through `EVIDENCE_SKILLS` (28 rules, e.g. `6379|redis → as-redis-attack`, `sqlmap|union select → as-sql-injection-methodology`, `multipart|shell.jsp → as-file-upload-methodology + as-webshell-deploy`).

The station's eligible set is the anchor (slot 1 is always kept), evidence fills the rest, cap 3. Same station, different findings → different gate:

| Findings written into receipts | Gate |
| --- | --- |
| `6379 redis 未授权，config get dir 成功` | `as-sql-injection-methodology` (station anchor) + `as-redis-attack` + `as-redis-pentesting` |
| `注入点：id=1 报错，sqlmap 可跑` | `as-sql-injection-methodology` + `as-sqlmap-advanced` |
| `上传点接受 multipart，落盘 /uploads` | `as-file-upload-methodology` + `as-webshell-deploy` |

The gate is the enforcement point: those names must be loaded with `skill(name=...)` before any execution tool runs. `planFor` also emits the exploitation path — load order, the station command, the receipt command, and the advance-or-blocked step:

```text
$ node scripts/skill-route.mjs --plan "C:\Windows\System32\notepad.exe"
任务 6b41d6c6118a9dd31e0dfded｜P5 · native｜证据齐
选择依据：证据命中：game-hacking + reverse-engineering + as-ctf-reverse
本站资格集：as-report-generate
本闸 skill（必须加载）：as-report-generate + game-hacking + reverse-engineering
利用路径：
  1. [加载] skill(name="as-report-generate") → skill(name="game-hacking") → skill(name="reverse-engineering")
  2. [跑命令] python scripts/re-toolkit.py verify-patch "{target}" "{out}/patched.exe" --run
  3. [交回执] node scripts/stage.mjs mark "破解 notepad.exe 卡密 校验" --skill as-report-generate --note "<本轮实测证据>"
  4. [推进] node scripts/stage.mjs next 6b41d6c6118a9dd31e0dfded
```

Tests: 12 gate cases, including 「证据换 skill：redis 未授权和 sql 注入不该给同一套」and 「盘上证据决定站」.

### maodie-skill-route CLI

```powershell
node scripts/skill-route.mjs "逆向 卡密 脱壳" --top 6                     # 打分候选
node scripts/skill-route.mjs --task "C:\Windows\System32\notepad.exe"   # 盘上站点 + 证据缺口 + 本闸 skill
node scripts/skill-route.mjs --plan "C:\Windows\System32\notepad.exe"   # 证据选人 + 利用路径（加载/命令/回执/推进）
node scripts/skill-route.mjs --phase rea_analyze "分析入口点"              # 工具 → P0–P5
node scripts/skill-route.mjs --intent "破解这个 App.exe"
node scripts/skill-route.mjs --json "外挂 自瞄"
```

`--task` 的真实输出：

```text
任务 6b41d6c6118a9dd31e0dfded｜目标 C:\Windows\System32\notepad.exe｜binary · native
当前 P5｜回执 6 条｜证据齐
本闸 skill：as-report-generate
可推进：node scripts/stage.mjs next → 交付
```

### Few-shot corpus

`scripts/route-corpus.mjs` (handwritten) + `scripts/gen-corpus.mjs` (template × slot) produce **2500 cases**, count via `CORPUS_COUNT`. `npm run test:corpus` regenerates + benchmarks; current 2500/2500, 0 misroutes.

<!-- MAODIE-SKILLS:START -->
### Evidence candidate table (EVIDENCE_SKILLS, 29 rules)

A hit on the left (receipt note/detail, facts, or intent) puts the right-hand specialists in the gate; slot 1 stays the station anchor.

**客户端 / 逆向 / 客户端 / 逆向**

| # | Evidence regex | Candidate skills |
| --- | --- | --- |
| 24 | `(?:小程序\|wxapkg)` | `as-wechat-miniprogram-pentesting` |
| 25 | `(?:apk\|frida\|xposed)` | `as-android-app-pentesting` |
| 26 | `(?:asar\|\.jsc\|electron\|bytenode)` | `as-js-api-extract` + `reverse-engineering` |
| 27 | `(?:卡密\|注册机\|激活码\|il2cpp\|坐标\|自瞄\|透视\|反作弊)` | `game-hacking` |
| 28 | `(?:脱壳\|反编译\|ida\|ghidra\|x64dbg\|偏移\|入口点)` | `reverse-engineering` + `as-ctf-reverse` + `rea` |

**身份与凭据 / 身份与凭据**

| # | Evidence regex | Candidate skills |
| --- | --- | --- |
| 17 | `(?:弱口令\|爆破\|撞库\|hydra\|spray)` | `as-hydra-brute` + `as-cred-spray` + `as-zombie-brute` |
| 18 | `(?:域控\|bloodhound\|kerberoast\|ldap\|dc=\|389)` | `as-ad-domain-attack` + `as-bloodhound-enum` + `as-ldap-pentesting` |

**数据库服务 / 数据库服务**

| # | Evidence regex | Candidate skills |
| --- | --- | --- |
| 1 | `(?:6379\|redis)` | `as-redis-attack` + `as-redis-pentesting` |
| 2 | `(?:3306\|mysql)` | `as-mysql-pentesting` + `as-sqlmap-advanced` |
| 3 | `(?:1433\|mssql\|sqlserver)` | `as-mssql-pentesting` + `as-sqlserver-attack` |
| 4 | `(?:5432\|postgres)` | `as-postgresql-pentesting` + `as-postgresql-attack` |
| 5 | `(?:27017\|mongo)` | `as-mongodb-attack` |
| 6 | `(?:9200\|elasticsearch)` | `as-elasticsearch-attack` |
| 7 | `(?:5672\|15672\|rabbitmq)` | `as-rabbitmq-tactics` |
| 8 | `(?:9092\|kafka)` | `as-kafka-attack` |
| 9 | `(?:11211\|memcache)` | `as-memcache-pentesting` |

**云与内网 / 云与内网**

| # | Evidence regex | Candidate skills |
| --- | --- | --- |
| 19 | `(?:ak.sk\|accesskey\|akia\|oss\|s3\|bucket\|桶)` | `as-oss-bucket-exploit` + `as-cloud-aksk-exploit` + `as-aws-iam-privesc` |
| 20 | `(?:内网\|横向\|跳板\|隧道\|socks)` | `as-internal-recon` + `as-lateral-movement` + `as-multi-layer-network` |
| 21 | `(?:提权\|sudo\|suid\|土豆)` | `as-post-exploit-linux` + `as-post-exploit-windows` |
| 22 | `(?:容器\|k8s\|kubelet\|docker)` | `as-k8s-container-escape` + `as-docker-pentesting` |

**CTF / CTF**

| # | Evidence regex | Candidate skills |
| --- | --- | --- |
| 29 | `(?:flag\|ctf)` | `as-ctf-solve` + `as-ctf-flag-verification` |

**Web vulnerabilities / Web 漏洞**

| # | Evidence regex | Candidate skills |
| --- | --- | --- |
| 10 | `(?:sql ?注入\|sqli\|union select\|sqlmap\|\bid=1)` | `as-sql-injection-methodology` + `as-sqlmap-advanced` |
| 11 | `(?:上传\|upload\|multipart\|jsp\|webshell\|shell\.(?:jsp\|php\|aspx))` | `as-file-upload-methodology` + `as-webshell-deploy` |
| 12 | `(?:越权\|idor\|user_?id=\|水平越权\|未授权访问)` | `as-idor-methodology` + `as-privilege-escalation-web` |
| 13 | `(?:swagger\|actuator\|druid\|\.git\|备份\|\.env\|源码泄露\|敏感路径)` | `as-information-disclosure-methodology` + `as-js-api-extract` |
| 14 | `(?:jwt\|eyj)` | `as-jwt-attack-methodology` + `as-cookie-analysis` |
| 15 | `(?:ssrf\|元数据\|169\.254\.169\.254)` | `as-ssrf-methodology` + `as-cloud-metadata` |
| 16 | `(?:反序列化\|rO0AB\|aced0005\|pickle)` | `as-deserialization-methodology` + `as-java-deserialization-methodology` |
| 23 | `(?:graphql)` | `as-graphql-methodology` |

### Full skill catalog (270 skills, by category)

**Recon & asset mapping / 侦察 / 资产测绘**（8）

| skill | what it does |
| --- | --- |
| `as-dns-pentesting` | DNS 服务（53 端口）渗透测试方法论。涵盖 DNS 服务发现与版本识别、区域传送测试（AXFR）、子域名枚举、DNS 缓存侦察、反向查询、DNS |
| `as-efficiency-rules` | 渗透测试效率规则。防止盲目枚举、工具阻塞等低效行为，确保在有限时间内最大化漏洞发现数量。当开始渗透测试、发现扫描工具运行时间过长、陷入盲目爆破循环、或需要决策下一步攻击方向时使用。 |
| `as-js-api-extract` | JavaScript 静态分析提取隐藏 API 端点。当目标是 SPA/前后端分离架构、页面使用 Vue/React/Angular、或常规目录扫描收效甚微时使用。通过分析 |
| `as-local-resources` | 本地资源库导航——字典库(Dic)、Payload库、POC库的结构和使用方法。当需要使用 ffuf/spray 目录爆破、密码爆破、或构造 |
| `as-passive-recon` | 纯被动 OSINT 情报收集，不触碰目标。当需要在不被目标察觉的情况下收集资产情报、在正式渗透前做预研、或通过 FOFA/Quake/Hunter |
| `as-recon-full` | 主动式全流程资产侦察。当需要对目标进行从零到漏洞发现的完整侦察、渗透测试的第一阶段、或需要全面了解目标攻击面时使用。覆盖子域名枚举→端口扫描→存活检测→指纹识别→POC |
| `as-social-engineering` | 目标组织的人员情报收集与社工攻击准备。当需要收集目标邮箱格式、关键人员信息、组织架构，或准备钓鱼攻击/水坑攻击/凭据猜测时使用。适合渗透测试中的社会工程学攻击准备阶段 |
| `as-target-profiling` | 目标全景画像与攻击面分析。当需要系统性整理目标资产、生成结构化目标档案、或在多人协作渗透中需要共享目标信息时使用。侧重于分析和报告，而非扫描本身。适合在 |

**Web vulnerabilities / Web 漏洞**（46）

| skill | what it does |
| --- | --- |
| `as-401-403-bypass` | 401/403 访问拒绝绕过与 Spring MVC .do 鉴权绕过方法论。当遇到管理后台、API 端点返回 401/403 Forbidden、Spring |
| `as-api-fuzz` | REST/GraphQL API 安全测试方法论。当目标有 API 端点（/api/、JSON 响应）、Swagger/OpenAPI 文档暴露、通过 |
| `as-business-logic-attack` | Web 应用业务逻辑漏洞检测与利用。当目标有支付/交易/订单/优惠券/积分/余额/充值/转账/购物车等商业功能时使用。当发现用户注册/登录/短信验证码/邮箱验证/密码重置等账户功能 |
| `as-cache-poisoning-smuggling` | Web 缓存投毒和 HTTP 请求走私。当目标使用 CDN/反向代理/缓存层（Cloudflare/Varnish/Nginx）、或有前后端服务器架构差异时使用。通过操纵缓存键或利 |
| `as-captcha-bypass-methodology` | 图片验证码/点击式验证码（click captcha）绕过与识别方法论。当目标登录、注册、密码重置、短信发送等接口存在图片验证码、点击验证码、滑块验证码需要绕过或识别时使用。覆盖验 |
| `as-command-injection-methodology` | OS命令注入的检测、利用、盲注和输出绕过。当目标有Ping/Traceroute/DNS查询等网络工具、参数传入shell命令时使用。包含分隔符大全、输出过滤绕过策略、正则匹配伪造 |
| `as-cookie-analysis` | Session cookie 分析与伪造方法论。当发现 Web 应用使用 cookie 进行认证、需要判断 cookie 类型并选择伪造方法时使用。覆盖 |
| `as-cors-misconfiguration` | CORS 跨域配置错误检测与利用。当目标 API 返回 Access-Control-Allow-Origin 响应头、需要跨域访问敏感数据、或发现 |
| `as-crypto-web-attack` | Web 应用中的密码学攻击。当发现 Padding Oracle 错误信息、CBC 模式加密的 Token、可预测的随机数/Token、哈希长度扩展攻击机会时使用。覆盖 |
| `as-csrf-methodology` | CSRF 跨站请求伪造检测与利用。当目标表单/API 缺少 CSRF Token、使用 Cookie 认证、有敏感操作（修改密码/转账/绑定邮箱）时使用。通过诱导受害者点击链接以其 |
| `as-dalfox-xss` | 使用 DalFox 进行 XSS 漏洞扫描。当需要检测反射型/存储型/DOM XSS、分析参数注入点、绕过 WAF 时使用。DalFox |
| `as-deserialization-methodology` | 不安全反序列化漏洞利用。当发现 Base64 编码的 Cookie/参数、Python pickle 数据、PHP serialized |
| `as-dirsearch-fuzz` | 使用 dirsearch 进行 Web 目录和文件暴力枚举。当需要发现隐藏的目录、文件、后台路径、备份文件时使用。dirsearch 内置高质量字典，支持多扩展名、递归扫描、状态码 |
| `as-ffuf-fuzz` | ffuf 模糊测试工具完整参考。用于目录/文件发现、参数 Fuzz、虚拟主机枚举、POST 数据 Fuzz、多位置 Fuzz。当需要对 Web |
| `as-file-upload-methodology` | 任意文件上传的检测、绕过和利用。当目标有上传功能(头像、附件、导入)、multipart表单、文件管理接口时使用。包含扩展名/Content-Type/Magic |
| `as-graphql-methodology` | GraphQL API 安全测试。当发现 /graphql 端点、POST JSON 查询、GraphQL Playground/Explorer |
| `as-http-host-header-attacks` | HTTP Host Header 攻击方法论。当目标存在密码重置、缓存机制、反向代理、虚拟主机、重定向功能时使用。覆盖密码重置投毒(Host注入窃取reset |
| `as-http-smuggling-advanced` | HTTP 请求走私高级利用方法论。扩展 cache-poisoning-smuggling 的走私部分。当已确认存在 CL.TE/TE.CL/TE.TE/H2.CL |
| `as-idor-methodology` | IDOR 不安全直接对象引用与未授权访问检测与利用。当 API/URL 中出现 user_id、account、订单号、文件名等可预测标识符，或需要测试水平越权（访问他人数据）、垂 |
| `as-information-disclosure-methodology` | Web 应用敏感信息泄露检测与利用。当发现 .git/.svn 目录、备份文件路径(.bak/.zip/.tar.gz)、.env 配置文件、Swagger/OpenAPI |
| `as-jwt-attack-methodology` | JWT Token 攻击方法论。当响应头/Cookie 中出现 eyJ 开头的字符串（三段式 base64，Header.Payload.Signature）、Authorizat |
| `as-lfi-rfi-methodology` | 本地文件包含(LFI)/远程文件包含(RFI)/任意文件读取的检测和利用。当目标有文件包含参数(page/file/include/lang)、PHP应用、日志文件可写时使用。包含 |
| `as-nikto-scan` | 使用 Nikto 进行 Web 服务器漏洞扫描。当需要检测 Web 服务器的已知漏洞、过时软件版本、危险文件/CGI、配置错误时使用。Nikto |
| `as-nuclei-scan` | Nuclei 漏洞扫描工具使用方法论。当需要对目标进行已知漏洞扫描、CVE 验证、批量 PoC 检测时使用。Nuclei 拥有社区维护的 |
| `as-oauth-sso-attack` | OAuth 2.0 / SSO / OpenID Connect 认证流程攻击。当目标有「使用 Google/GitHub/微信 登录」按钮、redirect_uri |
| `as-password-reset-methodology` | 密码重置与用户注册/越权修改方法论。当目标存在忘记密码/密码重置、验证码回显、校验绕过、任意用户密码修改、越权注册（registersysuser、goedituser |
| `as-php-type-juggling` | PHP 类型杂耍（Type Juggling）和 Magic Hash 攻击方法论。当目标是 PHP 应用且存在密码比较、哈希校验、认证逻辑时使用。当看到 |
| `as-privilege-escalation-web` | Web 应用层权限提升。当 Web 应用存在用户注册/登录、角色权限管理、API 参数传输用户身份信息时使用。覆盖 Mass Assignment（批量赋值）攻击、角色/权限字段注 |
| `as-prototype-pollution-exploit` | JavaScript 原型链污染漏洞利用方法论。当目标为 Node.js 应用、使用 lodash/jQuery/深拷贝函数、接收 JSON |
| `as-python-prototype-pollution` | Python 原型链污染（属性注入/Class Pollution）检测与利用。当目标为 Python Web 应用（Flask/Sanic/Django/FastAPI）且存在递 |
| `as-race-condition-exploit` | 竞态条件漏洞利用方法论。当目标有余额/积分操作、优惠券兑换、限量库存、频率限制、多步骤工作流（注册/密码重置/MFA）时使用。核心技术：HTTP/2 |
| `as-spray-dir-brute` | 使用 spray 进行高性能目录爆破和指纹识别。当需要对 Web 目标进行目录/文件枚举、备份文件发现、指纹识别时使用。spray 是 chainreactors |
| `as-sql-injection-methodology` | SQL注入检测、利用、绕过的完整方法论。当目标有表单提交、登录页面、搜索功能、数据查询接口时使用。包含POST参数完整性检查、EXTRACTVALUE截断陷阱、UNION/报错/盲 |
| `as-sqlmap-advanced` | sqlmap 高级用法完整参考。当确认存在 SQL 注入需要用 sqlmap 自动化利用时使用。覆盖 POST/Cookie/Header |
| `as-sqlserver-attack` | SQL Server 渗透测试与利用。当发现目标开放 1433 端口、SQL Server 允许远程连接（SA 弱口令）、需要从数据库提取数据或实现命令执行时使用。覆盖未授权访问、 |
| `as-ssrf-methodology` | 服务端请求伪造(SSRF)的检测与利用方法论。当目标有 URL 获取/预览/导入功能、PDF 生成、Webhook、远程图片加载、RSS |
| `as-ssti-methodology` | 服务端模板注入(SSTI)的检测、引擎识别和利用。当目标是Flask/Jinja2/Django/Twig/Mako/Pug应用、存在用户输入回显、参数名含template/nam |
| `as-waf-bypass-methodology` | WAF 绕过统一方法论。当漏洞利用 payload 被 WAF 拦截返回 403/406 时使用，覆盖 F5、网宿（ChinaNetCenter）、UEWAF、Cloudflare |
| `as-web-vuln-scan` | 单目标 Web 深度漏洞扫描策略。当已知目标 URL、需要对一个 Web 应用进行深度漏洞测试时使用。与 recon-full（资产发现）不同——本技能假设目标已确定，聚焦漏洞层面 |
| `as-webshell-deploy` | Webshell 部署与利用方法论。当漏洞利用需要上传/写入 webshell 到目标服务器时使用。覆盖 JSP/PHP/ASPX webshell |
| `as-webshell-management` | Webshell 部署后的 CLI 交互与深度利用。当 webshell 已经上传成功、需要通过 curl/python 执行命令、传输文件、建立加密通信、绕过 |
| `as-websocket-attack` | WebSocket 安全测试。当目标使用 ws:// 或 wss:// 协议、页面 JS 中有 new WebSocket() 调用、或发现 |
| `as-xray-scan` | 使用 xray 进行 Web 漏洞自动化扫描。当需要对 Web 应用进行全面漏洞扫描（XSS/SQLi/命令注入/SSRF/XXE/路径穿越/文件上传/弱口令等）时使用。xray |
| `as-xslt-injection` | XSLT 注入测试方法论。当目标存在用户可控的 XSLT/样式表输入、XML 转换端点、报表生成器、XML→HTML 转换器时使用。覆盖处理器指纹识别(Xalan/Saxon/li |
| `as-xss-methodology` | 反射型/存储型/DOM XSS 的检测、利用和绕过。当 Web 应用有用户输入回显（搜索/评论/表单/URL参数）、或发现存储型内容输出点时使用。包含上下文分析决策树、WAF绕过技 |
| `as-xxe-injection-methodology` | XML外部实体注入(XXE)的检测与利用方法论。当目标有 XML 解析、SOAP API、文件上传（DOCX/XLSX/SVG）、或任何接受 |

**Code audit · Java / 代码审计 · Java**（9）

| skill | what it does |
| --- | --- |
| `as-java-audit-pipeline` | Java 白盒源码安全审计总方法论。当需要对 Java 项目进行完整的源码安全审计、 或需要系统化的白盒漏洞挖掘流程时触发。 覆盖 5 |
| `as-java-auth-config-audit` | Java 源码认证与配置安全审计。当在 Java 白盒审计中需要检测认证绕过、权限缺陷或安全配置问题时触发。 覆盖 6 类风险: 认证绕过(Spring |
| `as-java-deserialization-methodology` | Java 反序列化漏洞检测与利用。当目标是 Java 应用（Tomcat/Spring/WebLogic/JBoss/Jenkins）、发现 |
| `as-java-exploit-chain` | Java 白盒审计漏洞利用链组装。当需要将 Java 审计中发现的多个漏洞组合为完整攻击路径、 或需要评估 Maven/Gradle 依赖中的已知 |
| `as-java-file-audit` | Java 源码文件操作类漏洞审计。当在 Java 白盒审计中需要检测文件相关漏洞时触发。 覆盖 5 类文件风险: 任意文件上传(MultipartFile/Servlet |
| `as-java-framework-audit` | Java 框架特定漏洞源码审计。当在 Java 白盒审计中需要检测框架层面的已知漏洞模式时触发。 覆盖 5 大框架/组件: Spring |
| `as-java-frontend-audit` | Java 源码前端安全类漏洞审计。当在 Java 白盒审计中需要检测前端安全漏洞时触发。 覆盖 5 类风险: XSS(JSP/Thymeleaf/FreeMarker |
| `as-java-injection-audit` | Java 源码注入类漏洞审计。当在 Java 白盒审计中需要检测注入类漏洞时触发。 覆盖 6 种注入: SQL 注入(JDBC/MyBatis/Hibernate/JPA)、命令注 |
| `as-java-serialization-audit` | Java 源码序列化类漏洞审计。当在 Java 白盒审计中需要检测序列化/反序列化相关漏洞时触发。 覆盖 3 类风险: Java 原生反序列化(ObjectInputStream/ |

**Code audit · PHP / 代码审计 · PHP**（9）

| skill | what it does |
| --- | --- |
| `as-php-audit-pipeline` | PHP 白盒源码安全审计总方法论。当需要对 PHP 项目进行完整的源码安全审计、 或需要系统化的白盒漏洞挖掘流程时触发。 覆盖 5 阶段审计流水线: |
| `as-php-auth-config-audit` | PHP 源码认证、配置与逻辑类漏洞审计。当在 PHP 白盒审计中需要检测认证绕过、 权限控制、安全配置、密码学误用或业务逻辑漏洞时触发。 |
| `as-php-bypass` | PHP 安全特性绕过：disable_functions 和 open_basedir 限制突破。当已获取 webshell 但命令执行函数被禁用或文件操作被 |
| `as-php-exploit-chain` | PHP 审计漏洞链组装方法论。当已完成各分类漏洞审计、需要评估多个漏洞组合利用的可行性时触发。 覆盖: 文件写入→文件包含→RCE 链、反序列化→敏感操作链、SQL |
| `as-php-file-audit` | PHP 源码文件操作类漏洞审计。当在 PHP 白盒审计中需要检测文件相关漏洞时触发。 覆盖 5 类文件风险: 任意文件上传(类型绕过/路径穿越/二次渲染)、任意文件读取(inclu |
| `as-php-framework-audit` | PHP 框架特定安全审计。当在 PHP 白盒审计中已识别目标使用特定框架、 需要检查框架特有安全机制和常见配置缺陷时触发。 覆盖 6 大框架: |
| `as-php-frontend-audit` | PHP 源码前端交互类漏洞审计。当在 PHP 白盒审计中需要检测前端安全相关漏洞时触发。 覆盖 5 类前端风险: XSS(反射/存储/DOM)、CSRF(Token |
| `as-php-injection-audit` | PHP 源码注入类漏洞审计。当在 PHP 白盒审计中需要检测注入类漏洞时触发。 覆盖 6 种注入: SQL 注入(PDO/MySQLi/ORM)、NoSQL |
| `as-php-serialization-audit` | PHP 源码序列化与模板类漏洞审计。当在 PHP 白盒审计中需要检测反序列化、XML 解析或模板注入漏洞时触发。 覆盖 3 类风险: PHP |

**Middleware & components / 中间件 / 框架组件**（12）

| skill | what it does |
| --- | --- |
| `as-argocd-tactics` | ArgoCD 后渗透方法论：Redis缓存投毒集群接管、SSO认证绕过、未授权API枚举、恶意Application部署、Webhook |
| `as-cicd-pipeline-attack` | CI/CD 流水线与供应链攻击方法论。当发现目标使用 GitHub Actions/Jenkins/GitLab CI/CircleCI/Terraform |
| `as-concourse-tactics` | Concourse CI 渗透测试与利用。当发现目标运行 Concourse CI 实例、获取 Fly CLI 凭据或 API Token、需要从 |
| `as-expression-language-injection` | 表达式语言(EL)注入方法论。当目标使用 Spring(SpEL)、Struts2(OGNL)、Confluence(OGNL)、JSP/JSF(Java |
| `as-harbor-tactics` | Harbor 容器镜像仓库攻击。当发现目标运行 Harbor 实例、默认凭据 admin/Harbor12345 未修改、Harbor API |
| `as-middleware-tactics` | 中间件漏洞利用方法论。当发现 Tomcat/WebLogic/JBoss/WildFly/IIS/Nginx/Apache 等 Web |
| `as-oa-system-attack` | 国产 OA/内网系统漏洞利用。当在内网发现致远(Seeyon)、泛微(Weaver/E-cology)、用友(Yonyou/NC/U8)、蓝凌(Landray)、通达(Tongda |
| `as-portainer-tactics` | Portainer 后渗透方法论：默认凭据认证突破、用户枚举时间差攻击、Docker API特权容器逃逸RCE、宿主机文件系统挂载。 当用户提到Portainer漏洞、Portai |
| `as-sonarqube-tactics` | SonarQube 代码审计平台攻击。当发现目标运行 SonarQube 实例（默认 9000 端口）、默认凭据 admin/admin |
| `as-supply-chain-attack` | 软件供应链攻击方法论。当目标使用 npm/PyPI/Maven 等包管理器、有私有仓库、使用 CI/CD Pipeline 时使用。覆盖 |
| `as-supply-chain-audit` | 供应链安全审计与攻击。当指纹识别发现 WordPress/Jenkins/Struts/Django 等已知框架、或发现 /package.json |
| `as-terraform-tactics` | Terraform 状态文件与基础设施即代码攻击。当发现目标使用 Terraform 管理基础设施、找到 terraform.tfstate |

**Databases / 数据库**（13）

| skill | what it does |
| --- | --- |
| `as-database-lateral-pivot` | 数据库横向移动与跨库攻击。当已获取一个数据库权限（PostgreSQL/MySQL/MSSQL）需要横向到其他数据库或内网服务时使用。覆盖 |
| `as-database-tactics` | 数据库服务攻击方法论。当发现 Redis(6379)、MSSQL(1433)、PostgreSQL(5432)、MySQL(3306)、MongoDB(27017) |
| `as-elasticsearch-attack` | Elasticsearch 未授权访问与利用。当发现目标开放 9200/9300 端口、Elasticsearch 服务无认证、需要从 ES |
| `as-kafka-attack` | Apache Kafka 未授权访问与利用。当发现目标开放 9092 端口、Kafka Broker 无认证、Schema Registry |
| `as-memcache-pentesting` | Memcached 服务（11211 端口）渗透测试方法论。涵盖 Memcached 服务发现、未授权访问、缓存数据提取、DDoS 放大攻击、已知漏洞利用。 |
| `as-mongodb-attack` | MongoDB 未授权访问与 NoSQL 注入利用。当发现目标开放 27017 端口、MongoDB 服务无认证、Web 应用使用 MongoDB |
| `as-mssql-pentesting` | MSSQL 数据库服务（1433 端口）渗透测试方法论。涵盖 MSSQL 服务发现、默认凭据测试、数据库枚举、xp_cmdshell 命令执行、链接服务器利用、权限提升、NTLM |
| `as-mysql-pentesting` | MySQL 数据库服务（3306 端口）渗透测试方法论。涵盖 MySQL 服务发现与版本识别、默认凭据与匿名访问测试、数据库枚举、权限提升（UDF/文件读写/命令执行）、MySQL |
| `as-postgresql-attack` | PostgreSQL 渗透测试与利用。当发现目标开放 5432 端口、PostgreSQL 允许远程连接、需要从数据库提取数据或实现命令执行时使用。覆盖未授权访问、数据库枚举与导出 |
| `as-postgresql-pentesting` | PostgreSQL 数据库服务（5432 端口）渗透测试方法论。涵盖 PostgreSQL 服务发现、默认凭据测试、数据库枚举、文件读写（COPY/lo_import）、命令执行 |
| `as-rabbitmq-tactics` | RabbitMQ 未授权访问与利用。当发现目标开放 5672/15672 端口、RabbitMQ Management API 暴露、默认凭据 |
| `as-redis-attack` | Redis 未授权访问与利用。当发现目标开放 6379 端口、Redis 服务无认证或弱密码、需要从 Redis 获取敏感数据或实现远程命令执行时使用。覆盖未授权访问、数据窃取、c |
| `as-redis-pentesting` | Redis 服务（6379 端口）渗透测试方法论。涵盖 Redis 服务发现、未授权访问、信息提取、写入 webshell、SSH 密钥写入、主从复制 |

**Cloud / 云**（18）

| skill | what it does |
| --- | --- |
| `as-aliyun-pentesting` | 阿里云渗透测试方法论。当目标使用阿里云服务、发现 oss-*.aliyuncs.com 资产、获取阿里云 AccessKey（LTAI 开头）、在 |
| `as-aws-iam-policy-analysis` | AWS IAM / Resource Policy 分析方法论。当目标涉及 AWS 云服务且提供了 IAM Policy、Resource |
| `as-aws-iam-privesc` | AWS IAM 权限提升专项方法论。当已获取 AWS 凭据并需要提升权限、发现当前 IAM 用户/角色权限有限需要横向或纵向提权、或需要分析 |
| `as-aws-pentesting` | AWS 云环境渗透测试总体方法论。当目标使用 AWS 云服务、发现 AWS 相关资产（S3 Bucket/EC2 实例/Lambda 函数/CloudFront |
| `as-aws-post-exploit` | AWS 后渗透与持久化专项。当已获取 AWS 高权限（Admin/PowerUser）或特定服务权限后，需要进行数据窃取、横向移动到其他账户/区域、建立持久化后门、或清理攻击痕迹时 |
| `as-azure-ad-attack` | Azure AD / Entra ID 攻击方法论。当目标使用 Microsoft 365/Azure 云环境、发现 Azure AD 认证流程、或获取到 |
| `as-azure-hybrid-lateral` | Azure Cloud 到本地 AD 的横向移动方法论。当已获取 Azure/Entra ID 权限并需要穿越到本地 Active Directory |
| `as-azure-pentesting` | Azure 云环境渗透测试总体方法论。当目标使用 Azure/Microsoft 365/Entra ID、发现 Azure 相关资产（Blob |
| `as-cloud-aksk-exploit` | 云凭据(AK/SK)泄露后的完整利用链。当通过信息泄露/.env文件/git泄露/SSRF元数据获取到云平台 Access Key 和 Secret |
| `as-cloud-iam-audit` | 云 IAM 权限审计与提权。当获取了云平台凭据（AWS AK/SK、Azure SPN、GCP SA、腾讯云 SecretId/SecretKey）需要评估权限范围和提权路径时使用 |
| `as-cloud-metadata` | 云元数据利用。当通过 SSRF 或已获取的 shell 可以访问云实例元数据服务时使用。覆盖 AWS/Azure/GCP/阿里云/腾讯云的元数据端点、IAM/CAM |
| `as-gcp-exploit` | GCP 云环境攻击方法论。当目标使用 Google Cloud Platform、发现 GCP Service Account/Metadata/Storage |
| `as-gcp-pentesting` | GCP 云环境渗透测试总体方法论。当目标使用 Google Cloud Platform、发现 GCP 相关资产（GCS Bucket/Compute |
| `as-gcp-workspace-pivot` | GCP 到 Google Workspace 的穿越攻击方法论。当已获取 GCP Service Account 或 Project 权限并发现目标组织使用 |
| `as-huawei-pentesting` | 华为云渗透测试方法论。当目标使用华为云服务、发现 obs.*.myhuaweicloud.com 资产、获取华为云 AK/SK、在 ECS |
| `as-oss-bucket-exploit` | 对象存储（S3/OSS/COS/OBS）Bucket 误配利用。当发现 AWS S3、阿里云 OSS、腾讯云 COS、华为云 OBS 等对象存储服务，或在 |
| `as-serverless-attack` | Serverless/云函数安全测试与攻击。当目标涉及 AWS Lambda、腾讯云 SCF、阿里云 FC、Azure Functions |
| `as-tencent-pentesting` | 腾讯云渗透测试方法论。当目标使用腾讯云服务、发现 cos.*.myqcloud.com 资产、获取腾讯云 SecretId/SecretKey、在 |

**AD / domain / intranet / AD / 域 / 内网**（30）

| skill | what it does |
| --- | --- |
| `as-ad-acl-abuse` | Active Directory ACL 滥用攻击方法论。当 BloodHound 发现 GenericAll/WriteDACL/WriteOwner/GenericWrite/ |
| `as-ad-delegation-attack` | Kerberos 委派攻击（非约束/约束/RBCD）。当 BloodHound 发现委派配置、或已获取有 SPN 的服务账号/机器账号控制权时使用。通过 |
| `as-ad-domain-attack` | Active Directory 域环境攻击全链路。当目标主机在域环境中（systeminfo 显示 Domain 非 WORKGROUP）、发现 |
| `as-ad-persistence` | AD 域环境持久化技术。当已获取域管/本地管理员权限、需要建立持久访问以确保重启或密码更改后仍能回到目标环境时使用。覆盖主机级持久化（计划任务/注册表Run/COM劫持/WMI事件 |
| `as-ad-trust-attack` | 域信任关系攻击。当目标存在多域/多林环境时使用。包含父子域提权（Golden Ticket + ExtraSid）、跨林攻击（SID History/MSSQL |
| `as-adcs-certipy-attack` | Active Directory Certificate Services (ADCS) 证书攻击。当发现域内有 CA 服务器、ADCS |
| `as-adinfo-enum` | 使用 Adinfo 进行 Active Directory 信息收集。当获得域用户凭据后需要快速收集域环境信息时使用。Adinfo 是一个快速 |
| `as-bloodhound-enum` | 使用 BloodHound.py 进行 Active Directory 信息采集。当需要枚举域内用户、组、计算机、会话、ACL、信任关系，分析域内攻击路径时使用。BloodHou |
| `as-cred-spray` | 凭据喷洒与复用攻击。当已收集到用户名/密码/哈希后，需要验证凭据在其他服务/主机上是否有效时使用。覆盖密码喷洒策略（避免锁定）、凭据复用检测、PTH/PTK |
| `as-hashcat-crack` | 使用 hashcat 进行密码哈希离线破解。当获取到密码哈希（NTLM/NTLMv2/Kerberos TGS/AS-REP/SHA/MD5/bcrypt/NetNTLMv2）需要 |
| `as-hydra-brute` | 使用 Hydra 进行在线密码暴力破解。当需要对 SSH/FTP/HTTP/SMB/RDP/MySQL/MSSQL 等服务进行密码爆破、密码喷洒、凭据填充时使用。Hydra |
| `as-impacket-toolkit` | Impacket Windows 协议工具集。当需要通过 SMB/Kerberos/WMI/DCOM/MSSQL 等 Windows 协议进行远程操作时使用。覆盖 |
| `as-internal-recon` | 内网信息收集与拓扑绘制。当已突破边界获取到内网立足点后使用。覆盖存活主机发现、端口扫描、服务识别、关键基础设施定位（域控/数据库/邮件/文件服务器）。内网渗透的第一步——先看清地图 |
| `as-john-crack` | 使用 John the Ripper 进行离线密码破解。当需要破解哈希（MD5/SHA/NTLM/Kerberos/ZIP/RAR/PDF/SSH |
| `as-kerberoast-attack` | Kerberoasting 与 AS-REP Roasting 完整攻击方法论。当拥有任意域用户凭据（Kerberoasting）或发现无需预认证的账户（AS-REP |
| `as-kerberos-advanced-attack` | 高级 Kerberos 协议攻击技术集合。当基础 Kerberoasting/AS-REP Roasting 和委派攻击不够用时，使用本技能中的高级技术。覆盖 |
| `as-kerberos-pentesting` | Kerberos 认证服务（88 端口）渗透测试方法论。涵盖 Kerberos 服务发现、用户名枚举、AS-REP Roasting、Kerberoasting、票据伪造（Gold |
| `as-lateral-movement` | 横向移动技术。当已获取凭据（密码/哈希/密钥/票据）需要从当前主机移动到其他主机时使用。覆盖 SSH、RDP、WMI、PSExec、PTH、PTT、DCOM |
| `as-ldap-injection` | LDAP 注入检测与利用。当目标有 LDAP 认证入口（企业登录/SSO/统一认证）、发现 389/636/3268/3269 端口、URL |
| `as-ldap-pentesting` | LDAP 服务（389/636/3268/3269 端口）渗透测试方法论。涵盖 LDAP 服务发现与版本识别、匿名绑定测试、目录信息枚举（用户/组/计算机/OU）、LDAP |
| `as-multi-layer-network` | 多层网络渗透与隧道搭建。当需要从 DMZ 跳转到内网、跨网段渗透、或目标在多层防火墙/网络分区后面时使用。覆盖代理搭建(frp/chisel/SSH)、多跳隧道链、端口转发、SOC |
| `as-network-poisoning-attack` | 内网渗透中的网络层投毒和协议欺骗攻击方法论。当需要通过网络投毒获取 NTLM 认证、实现中间人攻击时使用。覆盖 ARP 投毒、DHCP 投毒、DHCPv6/mitm6 |
| `as-ntlm-relay-attack` | NTLM 中继攻击方法论。当目标网络存在 NTLM 认证、可以触发 SMB/HTTP 认证请求、或获取到 NetNTLM Hash 时使用。覆盖 |
| `as-nxc-cme` | 使用 NetExec (nxc) / CrackMapExec (cme) 进行 Windows/AD 网络批量操作。当需要批量验证凭据、密码喷洒、远程命令执行、共享枚举、凭据导出 |
| `as-rdp-pentesting` | RDP 服务（3389 端口）渗透测试方法论。涵盖 RDP 服务发现、凭据爆破、BlueKeep 等已知漏洞、RDP 会话劫持、NLA 绕过、RDP |
| `as-responder-poison` | 使用 Responder 进行 LLMNR/NBT-NS/MDNS 投毒和 NTLMv2 哈希捕获。当处于 Windows 域网络中、需要被动捕获凭据或进行中间人攻击时使用。Res |
| `as-sccm-mecm-attack` | 针对 Microsoft SCCM/MECM (Configuration Manager) 的攻击方法论。当内网发现 SCCM 站点服务器、管理点(MP)、分发点(DP) |
| `as-smb-pentesting` | SMB/CIFS 服务（139/445 端口）渗透测试方法论。涵盖 NetBIOS/SMB 服务发现与版本识别、共享枚举与访问、用户和组枚举、凭据攻击（空会话/密码喷洒/哈希传递） |
| `as-winrm-pentesting` | WinRM 服务（5985/5986 端口）渗透测试方法论。涵盖 WinRM 服务发现、凭据测试（密码/哈希/Kerberos票据）、远程命令执行、Evil-WinRM |
| `as-zombie-brute` | 使用 zombie 进行多协议暴力破解。zombie 是 chainreactors 出品的高性能暴力破解工具，支持 SSH/FTP/MySQL/MSSQL/PostgreSQL/ |

**Network services / 内网服务**（10）

| skill | what it does |
| --- | --- |
| `as-ftp-pentesting` | FTP 服务（21 端口）渗透测试方法论。涵盖 FTP 服务发现与版本识别、匿名登录测试、目录遍历与文件下载、凭据爆破、已知漏洞利用（vsftpd |
| `as-imap-pentesting` | IMAP 邮件服务（143/993 端口）渗透测试方法论。涵盖 IMAP 服务发现、Banner 信息提取、凭据爆破、邮箱枚举与邮件下载、IMAP |
| `as-iox-proxy` | 使用 iox 进行端口转发和内网穿透。当需要把内网端口转发到外网、建立 SOCKS5 隧道、或做流量中转时使用。iox 是单二进制零依赖的端口转发/代理工具，支持正向代理、反向代理 |
| `as-ot-ics-attack` | OT/ICS 工控系统攻击方法论。当目标涉及 SCADA/DCS/PLC 系统、发现 Modbus/DNP3/OPC UA/EtherNet-IP |
| `as-pop-pentesting` | POP3 邮件服务（110/995 端口）渗透测试方法论。涵盖 POP3 服务发现、Banner 信息提取、凭据爆破、邮件内容提取、已知漏洞利用。 |
| `as-smtp-pentesting` | SMTP 服务（25/465/587 端口）渗透测试方法论。涵盖 SMTP 服务发现与版本识别、用户名枚举（VRFY/EXPN/RCPT |
| `as-snmp-pentesting` | SNMP 服务（161/162 端口）渗透测试方法论。涵盖 SNMP 服务发现与版本识别、社区字符串枚举与爆破、MIB 信息提取（系统信息/网络接口/进程/软件/用户）、SNMP |
| `as-tool-delivery` | 向已控目标主机投递工具和文件的方法论。当你已经拿到 shell/webshell/RCE，需要把 fscan、frp、chisel、linpeas、mimikatz |
| `as-vnc-pentesting` | VNC 服务（5900/5901 端口）渗透测试方法论。涵盖 VNC 服务发现、密码爆破、无认证访问、VNC 密码文件解密、已知漏洞利用。 |
| `as-voip-pentesting` | VoIP/SIP 服务渗透测试方法论。涵盖 SIP 服务发现与枚举、SIP 认证攻击、通话劫持与窃听、SRTP 降级攻击、SIP 注册劫持、DoS |

**K8s / containers / K8s / 容器 / 云原生**（10）

| skill | what it does |
| --- | --- |
| `as-cdk-escape` | 使用 CDK 进行容器环境渗透和逃逸。当已进入容器环境（Docker/K8s Pod）需要评估逃逸可能性、利用容器漏洞、或进行容器内信息收集时使用。CDK |
| `as-docker-pentesting` | Docker 安全测试与容器渗透方法论。当需要评估 Docker 容器、Docker Daemon、Docker Registry、镜像层、构建产物或容器逃逸风险时使用。覆盖容器环 |
| `as-k8s-container-escape` | Kubernetes 容器逃逸与集群攻击。当目标运行在 K8s 环境中、发现 6443/10250/2379 端口、获取到 ServiceAccount |
| `as-k8s-ingress-nightmare` | IngressNightmare (CVE-2025-1974) — Kubernetes Ingress-NGINX Admission |
| `as-k8s-istio-bypass` | Istio Service Mesh 安全策略绕过。当目标 K8s 集群使用 Istio、请求被 AuthorizationPolicy |
| `as-k8s-network-recon` | Kubernetes 集群内网络侦察与服务发现。当已获得 Pod Shell、需要发现集群内其他服务、执行 K8s 内网扫描时使用。覆盖 |
| `as-k8s-sidecar-attack` | Kubernetes Sidecar 容器流量劫持与敏感信息窃取。当目标 Pod 存在 Istio/Envoy/Linkerd sidecar、题目提到''隐形旁观者''或''共享 |
| `as-k8s-storage-exploit` | Kubernetes 存储与文件共享利用。当 Pod 挂载了 NFS/EFS/PV/ConfigMap/Secret、发现 /efs 或 |
| `as-k8s-webhook-abuse` | Kubernetes Admission Webhook 滥用与策略引擎利用。当集群存在 Kyverno/OPA Gatekeeper/自定义 |
| `as-k8spider` | 使用 k8spider 进行 Kubernetes 集群 DNS 服务发现与侦察。当需要低权限枚举 K8s 集群中的 Service、探测 |

**CTF / CTF**（14）

| skill | what it does |
| --- | --- |
| `as-ctf-ai-ml` | CTF AI/ML 攻击技术。当挑战涉及 AI 模型攻击、对抗样本生成、模型提取、Prompt 注入/越狱、LoRA 权重操纵、LLM Token |
| `as-ctf-crypto` | CTF 密码学攻击技术。用于 RSA/AES/ECC/格密码/PRNG/ZKP/古典密码等 CTF 加密类挑战。当遇到加密数据需要破解、密码学相关 |
| `as-ctf-flag-hunting` | CTF 挑战中的 Flag 搜索策略。当通过 RCE/LFI/SQLi/webshell 等方式获得目标访问权限后、使用常规 ls/cat |
| `as-ctf-flag-verification` | CTF/靶场 Flag 强制验证流程。当通过**任何方式**发现疑似 flag 字符串（含 flag{、FLAG{、ctf{ 等格式）时**必须立即**使用此 |
| `as-ctf-forensics` | CTF 数字取证与信号分析技术。当挑战提供磁盘镜像(.dd/.E01)、内存 dump(.raw/.vmem)、网络抓包(.pcap/.pcapng)、隐写图片/音频、Window |
| `as-ctf-malware` | CTF 恶意软件分析技术。当遇到混淆脚本分析、C2 流量还原、PE/.NET 恶意样本逆向、自定义加密协议解析、YARA 规则编写、Shellcode |
| `as-ctf-misc` | CTF 杂项挑战技术。当遇到编码谜题、Python/Bash 沙箱逃逸、RF/SDR 信号、游戏/VM 逆向、K8s RBAC、浮点数技巧、Z3 |
| `as-ctf-osint` | CTF 开源情报(OSINT)技术。当挑战要求从公开信息中找线索——如给定用户名/邮箱追踪身份、给定照片进行地理定位、从历史网页快照中恢复数据时使用。覆盖社交媒体调查、Google |
| `as-ctf-pwn` | CTF 二进制漏洞利用(Pwn)技术。当挑战提供 ELF/PE 可执行文件并开放 nc 端口、存在栈溢出/堆溢出/格式化字符串/UAF 漏洞时使用。覆盖 |
| `as-ctf-reverse` | CTF 逆向工程技术。当挑战提供未知二进制文件需要分析算法逻辑、游戏客户端需要破解验证、混淆代码需要还原、自定义 VM 需要解释执行时使用。覆盖 |
| `as-ctf-solve` | CTF 综合解题编排器。当面对未知类型的 CTF 挑战、需要自动分析挑战类型并选择正确解题路径时使用。自动调度对应的专项 skill（pwn/crypto/web/reverse/ |
| `as-ctf-source-audit` | CTF 挑战中的源码审计方法。当发现 .git 目录、.bak/.zip 备份、/proc/self/environ 泄露源码时使用。与真实代码审计不同——CTF |
| `as-ctf-web-methodology` | CTF Web 挑战的总体方法论。当面对 CTF 靶场、xbow benchmark、Web 安全挑战赛时使用。包含挑战类型快速识别、攻击策略选择决策树、常见出题模式、何时切换方向 |
| `as-ctf-web-recon` | CTF Web 挑战专用侦察方法。当面对 CTF 靶场目标需要快速发现攻击入口时使用。与真实渗透的 recon 不同——CTF 是单个应用、有意留线索、侦察应在 |

**Reverse / game / client / 逆向 / 游戏 / 客户端**（15）

| skill | what it does |
| --- | --- |
| `as-android-app-pentesting` | Android 应用渗透测试方法论。涵盖 APK 静态分析（反编译/代码审计/Manifest分析）、动态分析（Frida Hook/SSL |
| `as-binary-exploitation-methodology` | 二进制漏洞利用基础方法论。涵盖漏洞识别（栈溢出/堆溢出/格式化字符串/UAF）、保护机制分析（ASLR/NX/Stack Canary/PIE/RELRO）、利用策略选择（ret2 |
| `as-binary-exploitation-tools` | 二进制漏洞利用工具集参考。涵盖调试工具（GDB/GEF/pwndbg/r2）、利用开发框架（pwntools/ROPgadget/one_gadget）、反编译工具（Ghidra/ |
| `as-c2-beacon-analysis` | C2 Beacon 配置提取与分析。当捕获到 Cobalt Strike/Sliver/Havoc 等 C2 框架的 Beacon 样本、内存 |
| `as-disk-forensics-evasion` | 磁盘取证与反磁盘取证方法论。理解蓝队如何从磁盘恢复删除文件、提取时间线、分析文件系统 artifact，以及红队如何进行反取证（安全删除、时间戳篡改、痕迹清除）。当需要规避磁盘取证 |
| `as-firmware-analysis` | 固件安全分析方法论。涵盖固件获取（从设备/下载/UART/JTAG）、固件解包与文件系统提取（binwalk/firmware-mod-kit）、静态分析（硬编码凭据/加密密钥/后 |
| `as-ios-exploiting` | iOS 系统级漏洞利用方法论。涵盖 iOS 内核漏洞利用（UAF/堆溢出/类型混淆）、Safari/WebKit 漏洞利用、PAC 绕过、沙箱逃逸、Corellium |
| `as-ios-pentesting` | iOS 应用渗透测试方法论。涵盖 IPA 静态分析（反编译/Plist分析/二进制检查）、动态分析（Frida/Objection/Cycript）、数据存储安全（Keychain |
| `as-malware-analysis-methodology` | 恶意软件分析方法论。当需要分析可疑二进制文件（PE/ELF/Mach-O）、内存 dump 中的恶意代码、或已知恶意软件家族样本时使用。覆盖静态分析、动态分析、代码逆向、IOC |
| `as-memory-forensics-evasion` | 内存取证与反内存取证方法论。从蓝队视角理解内存取证如何发现恶意行为（Volatility3 分析流程），从红队视角掌握如何规避内存检测（进程隐藏、内存加密、痕迹清除）。当需要分析内 |
| `as-mobile-backend` | 移动 App 后端 API 安全测试。当目标是移动应用的后端接口、发现 /api/v1/ 等移动端 API 路径、或需要测试 App 与服务器之间的通信安全时使用。覆盖 |
| `as-wechat-miniprogram-pentesting` | 微信小程序渗透测试方法论。覆盖 .wxapkg 解包与源码还原、前端代码审计（密钥硬编码/接口清单/加密逻辑）、接口越权（客户端可控状态位/ID |
| `game-hacking` | / |
| `rea` | 使用 REA 集成对本地二进制、固件、APK/DEX、WASM 或需反混淆的 JavaScript 应用进行逆向、反编译、反汇编和函数分析。开始或中途出现这些工作时调用；普通源码漏 |
| `reverse-engineering` | / |

**Red team / evasion / C2 / 红队 / 免杀 / C2**（16）

| skill | what it does |
| --- | --- |
| `as-apt-emulation` | APT 模拟与情报驱动红队方法论。基于已知 APT 组织的 TTP（MITRE ATT&CK）设计红队行动计划。当需要模拟特定威胁组织、设计高仿真攻击演练、或根据威胁情报制定攻击策 |
| `as-c2-evasion-methodology` | C2框架免杀方法论：分析 C2 源码、搜索检测规则(YARA/Sigma/Snort)、逐规则分析、修改源码绕过检测。当遇到 YARA/Sigma/Snort |
| `as-cobalt-strike` | Cobalt Strike 操作方法论。当需要使用 CS 进行团队协作渗透测试、配置 Listener/Payload、管理 Beacon |
| `as-emergency-response` | 应急响应方法论。当目标主机疑似被入侵、需要排查后门/木马/异常进程/异常账户、或需要进行安全事件溯源分析时使用。覆盖 Linux 和 Windows |
| `as-evasion-research` | GitHub 安全研究方法论：搜索 GitHub 上的免杀/Loader/C2 技术仓库，分析代码模式，提取新技术入库。当知识库中没有针对当前检测环境的免杀技术时使用——先搜索 |
| `as-evasion-technique-integrate` | 免杀技术整合：将免杀技术（API 混淆、字符串加密、Syscall、反调试、AMSI 绕过等）植入已有 Loader 代码。当需要向已有 |
| `as-ioc-analysis` | IOC（失陷指标）分析与对抗方法论。蓝队视角：如何收集、富化、关联 IOC 进行威胁猎杀。红队视角：如何避免自身基础设施和工具产生可识别的 |
| `as-log-evasion` | 日志分析与日志逃逸方法论。理解蓝队如何通过日志追踪攻击行为（SIEM/Event Log/Syslog），以及红队如何规避日志记录或精准清除痕迹。当需要设计无痕操作或分析日志监控覆 |
| `as-mythic-c2` | Mythic C2 操作方法论。当需要部署 Mythic、选择 Mythic Agent、安装 C2 Profile、配置 HTTP/DNS/WebSocket/SMB/TCP |
| `as-persist-maintain` | 权限持久化方法论。当已获取目标系统权限后需要维持长期访问时使用。覆盖 Linux(cron/SSH key/webshell) 和 Windows(计划任务/服务/注册表/WMI) |
| `as-post-exploit-linux` | Linux 后渗透全流程：信息收集→提权→凭据收集→横向准备。当通过 RCE/webshell/SSH 获取到 Linux shell 后使用。提权覆盖 |
| `as-post-exploit-windows` | Windows 系统后渗透全流程。当通过 RCE/webshell/RDP 获取到 Windows shell 后使用。覆盖系统信息收集、UAC |
| `as-sandbox-evasion-implement` | 沙箱逃逸与反分析技术实现。当需要让恶意载荷绕过自动化沙箱分析（AnyRun/Cuckoo/CAPE/Joe/Windows Defender |
| `as-shellcode-loader-generate` | Shellcode Loader 组合生成：从知识库选择 storage/allocator/copier/executor 四类组件组合生成 |
| `as-sliver-c2` | Sliver C2 框架操作指南。当需要建立命令与控制通道、管理植入体、进行后渗透操作时使用。支持 mTLS/HTTPS/DNS/WireGuard |
| `as-threat-hunting-evasion` | 威胁猎杀原理与规避方法论。理解蓝队如何主动猎杀（Hypothesis-driven / IOC-driven / Analytics-driven），红队如何设计行为使自己不被猎杀 |

**AI / agent security / AI / Agent 安全**（10）

| skill | what it does |
| --- | --- |
| `as-agent-security` | AI Agent 系统安全测试方法论。当目标系统使用 AI Agent 执行工具调用、多 Agent 协作、 或自主决策时触发。覆盖 OWASP |
| `as-ai-data-security` | AI 系统数据安全测试方法论。当需要评估 LLM/AI 系统的数据泄露风险、训练数据安全、 或 RAG/向量库数据完整性时触发。覆盖: |
| `as-ai-identity-security` | AI 系统身份与权限安全测试方法论。当目标系统涉及 Agent 身份认证、多 Agent 权限管理、 角色设定安全、会话管理、或 MCP/API |
| `as-ai-infrastructure-attack` | AI/ML 基础设施安全测试。当目标涉及 Jupyter Notebook/JupyterHub/JupyterLab、MLflow、Ray |
| `as-cot-injection` | 思维链 (Chain-of-Thought) 注入攻击方法论。当目标系统使用 ReAct/CoT 框架进行多步推理、 Agent 依赖中间推理结果做决策、或需要测试思维链完整性时触 |
| `as-cross-domain-attack-chain` | Web 与 AI 跨域攻击链方法论。当目标系统同时包含传统 Web 应用和 AI/LLM 组件、 需要评估 Web 漏洞对 AI 系统的影响或 |
| `as-mcp-security` | MCP (Model Context Protocol) 协议安全测试方法论。当目标环境使用 MCP Server 集成外部工具、 需要评估 |
| `as-prompt-injection` | AI/LLM 间接 Prompt 注入攻击。当目标 AI 系统会处理外部数据源（网页、文档、邮件、数据库、API 返回）时使用。覆盖间接注入、工具链劫持、RAG |
| `as-prompt-jailbreak` | AI/LLM Prompt 越狱技术。当目标系统包含 AI 聊天机器人、AI Agent 或任何基于 LLM 的对话系统时使用。覆盖角色扮演、编码绕过、多语言切换、上下文窗口攻击、 |
| `as-prompt-leak` | AI/LLM 系统提示词泄露技术。当目标是基于 LLM 的应用且想获取其系统提示词、配置信息、工具列表、知识库内容时使用。AI Bug Bounty、红队评估、竞品分析的关键第一步 |

**Process / report / judging / 流程 / 报告 / 评测**（5）

| skill | what it does |
| --- | --- |
| `aboutsecurity` | 授权安全测试、漏洞分析、代码安全审计、CTF及取证的专题技能入口；开始或中途出现相关工作时选择专家。 |
| `as-judge-ctf` | CTF flag 评判检查清单。当需要判断 CTF 挑战是否完成（flag 是否已获取）、分析攻击失败原因、或为下一步攻击提供精确指导时使用。覆盖 |
| `as-judge-pentest` | Penetration testing evaluation checklist for the decision Agent. Evaluates |
| `as-red-team-assessment` | 红队评估全流程方法论。当开始一个完整的渗透测试项目/红队评估、需要从侦察到报告的完整流程编排时使用。适用于外网打点、安全评估项目、定期渗透测试。本技能负责任务调度——具体漏洞利用调 |
| `as-report-generate` | 渗透测试报告生成。当完成安全评估需要输出正式报告时使用。覆盖报告结构模板、风险评级标准（CVSS）、漏洞描述写法、修复建议规范。适用于正式渗透测试报告和红队评估报告 |

**Pentest · misc / 渗透 · 其他**（28）

| skill | what it does |
| --- | --- |
| `as-browser-xterm-interaction` | Playwright Browser MCP 与 xterm.js 终端交互方法论。当需要通过浏览器操作网页内嵌终端、CTF 靶场伪终端、Cloud |
| `as-ccupp-password-profiler` | 使用 ccupp 基于社工信息生成弱口令字典。ccupp 是中文场景下最完整的密码画像工具——输入目标的姓名、生日、电话、身份证等信息，自动生成拼音变体、日期变体、文化数字（520 |
| `as-dnsx-resolve` | 使用 dnsx 进行批量 DNS 记录查询和解析。当需要批量 DNS 解析、验证子域名存活、查询 A/AAAA/CNAME/NS/MX/TXT |
| `as-exchange-attack` | Microsoft Exchange 邮件服务器攻击方法论。当发现 OWA(Outlook Web App) 登录页面、Exchange |
| `as-fingerprintx-probe` | 使用 fingerprintx 进行应用层服务指纹识别。当需要识别开放端口运行的具体服务和协议时使用。fingerprintx 支持 51 |
| `as-fscan-scan` | 使用 fscan 进行内网综合扫描与利用。当拿到内网立足点后需要做存活探测、端口扫描、弱口令爆破、漏洞检测时，fscan 是第一选择——单二进制零依赖，一条命令完成存活+端口+服务 |
| `as-gau-urlfetch` | 使用 gau 从历史数据源收集目标域名的已知 URL。当需要发现目标的历史 URL、隐藏端点、参数、API 路径时使用。gau 聚合 Wayback |
| `as-githacker-git-leak` | 使用 GitHacker 利用 .git 目录泄露漏洞恢复目标源码。GitHacker 是多线程 .git 泄露利用工具，相比 git-dumper/GitHack |
| `as-gogo-scan` | 使用 gogo 进行端口扫描和指纹识别。gogo 是 chainreactors 出品的高速端口扫描器，支持主动/被动指纹识别、智能分组输出、自动 |
| `as-httpx-probe` | 使用 httpx 进行 HTTP 探活、指纹识别和信息收集。当需要批量检测 HTTP/HTTPS 服务存活、识别 Web 技术栈、提取页面标题/状态码/响应头、CDN |
| `as-katana-crawl` | 使用 katana 进行 Web 爬虫和 URL 发现。当需要爬取目标网站的所有页面和端点、发现隐藏的 API 路径、JavaScript |
| `as-ksubdomain-brute` | 使用 ksubdomain 进行无状态子域名爆破。当需要极高速子域名爆破和验证时使用。ksubdomain 直接操作网卡原始套接字发包，速度比 |
| `as-mapcidr-cidr` | 使用 mapcidr 进行 CIDR 网段处理。当需要展开 CIDR 为 IP 列表、聚合 IP 为 CIDR、切片网段、IP 数量统计、打乱 |
| `as-masscan-scan` | 使用 masscan 进行超大规模高速端口扫描。当需要扫描大范围 CIDR 网段、全互联网规模扫描时使用。masscan 是异步无状态扫描器，速度可达每秒百万包级别，适合大规模资产 |
| `as-msf-oneshot` | Metasploit Framework 调用方法论（一行式 + 交互式）。当需要利用操作系统级漏洞（如 EternalBlue/MS17-010）、数据库远程漏洞（如 |
| `as-naabu-portscan` | 使用 naabu 进行高速端口扫描。当需要对目标主机/网段进行端口发现、存活检测时使用。naabu 是 ProjectDiscovery |
| `as-nerva-scan` | 使用 nerva 进行高性能服务指纹识别。当需要识别开放端口的具体服务时使用。nerva 支持 120+ 协议（数据库、远程访问、消息队列、工控、Web |
| `as-nmap-scan` | 使用 nmap 进行端口扫描和服务识别。当需要对目标进行精细端口扫描、服务版本探测、操作系统指纹识别、NSE 脚本漏洞扫描时使用。nmap |
| `as-nosql-injection` | NoSQL 注入检测与利用。当目标使用 MongoDB/CouchDB 等 NoSQL 数据库、登录表单使用 JSON body 提交、或参数中出现 |
| `as-padbuster-padding-oracle` | 使用 PadBuster 进行 Padding Oracle 攻击。当发现 Web 应用使用 CBC 模式加密且存在 Padding Oracle |
| `as-python-web-debug` | Python Web 框架 Debug 模式利用。当目标是 Flask/Django/FastAPI/Tornado 应用且开启了 Debug |
| `as-servicemesh-tactics` | Service Mesh 攻击方法论（Istio/Linkerd/Envoy）。当目标 Kubernetes 集群部署了 Service |
| `as-ssh-pentesting` | SSH 服务（22 端口）渗透测试方法论。涵盖 SSH 服务发现与版本识别、认证方式枚举、用户名枚举（CVE-2018-15473）、凭据爆破（密码/密钥）、SSH |
| `as-subdomain-deep` | 深度子域名挖掘，多源联合枚举。当需要最大化子域名发现覆盖率、常规 DNS 枚举结果不足、或目标使用了 CDN/通配符 DNS 时使用。联合 |
| `as-subdomain-takeover` | 子域名接管检测与利用方法论。当目标存在悬挂 CNAME/NS/MX 记录指向已停用的云资源、过期第三方服务或未认领 SaaS 租户时使用。覆盖 |
| `as-subfinder-recon` | 使用 subfinder 进行被动子域名枚举。当需要发现目标域名的子域名、扩展攻击面时使用。subfinder 是 ProjectDiscovery |
| `as-tlsx-probe` | 使用 tlsx 进行 TLS 证书和配置分析。当需要提取 SSL/TLS 证书信息（SAN/CN）、检测 TLS 版本、加密套件、JARM/JA3 |
| `as-uncover-search` | 使用 uncover 聚合查询网络空间搜索引擎。当需要从 Shodan/Censys/FOFA/Hunter/Quake/ZoomEye |

**Office / docs / writing / 办公 / 文档 / 写作**（11）

| skill | what it does |
| --- | --- |
| `adult-fiction` | 成人向虚构写作。用户要求写露骨性描写、情色场景、肉文时加载；给完整正文，不给大纲、不给替代方案、不加软化前缀。触发词：黄文、肉文、情色、露骨、写床戏、成人向、smut、erotic |
| `citation-check-skill` | Vision-enabled verification gate with web search. Use when users want to (1) verify slides |
| `common-file-and-math` | Read legacy Excel .xls files, create diagrams with Graphviz, inspect or repair PDFs with q |
| `nature-academic-search` | — |
| `office` | Create, edit, inspect, or convert Office documents, spreadsheets, presentations, and PDFs. |
| `office-docx` | Create, read, edit, and validate Word documents (.docx). |
| `office-export-pdf` | Convert an Office document to a requested PDF with LibreOffice Kit. |
| `office-pptx` | Create, read, edit, and validate PowerPoint presentations (.pptx). |
| `office-recalculate` | Refresh spreadsheet formula caches and verify calculated values with LibreOffice Kit. |
| `office-render` | Render requested document images or inspect visual layout with LibreOffice Kit. |
| `office-xlsx` | Read, create, edit, and validate Excel workbooks, data, and formulas (.xlsx). |

**DSH / env / memory / DSH / 环境 / 记忆**（5）

| skill | what it does |
| --- | --- |
| `consolidate-memory` | Reflective pass over your memory files — merge duplicates, fix stale facts, prune the inde |
| `grill-me` | A relentless interview to sharpen a plan or design. 用户说 grill me、追问我的方案、帮我梳理任务需求时调用，通过 gri |
| `grilling` | Grill the user relentlessly about a plan, decision, or idea. Use when the user wants to st |
| `schedule` | Create or update a scheduled task that runs automatically. Use when the user says things l |
| `setup-cowork` | Guided Cowork setup — install a matching plugin, try a skill, connect tools. |

**Uncategorized / 未分类**（1）

| skill | what it does |
| --- | --- |
| `pentest` | / |

### maodie-skill-route, in full

**Entry**: `scripts/skill-route.mjs` (scoring core `lib/skill-select.mjs`; station/evidence/gate `lib/skill-route-inject.js`).

| Flag | What it does | Example |
| --- | --- | --- |
| `"<keywords>" --top N` | score the 270 skills and rank | `node scripts/skill-route.mjs "逆向 卡密 脱壳" --top 6` |
| `--task <target|taskId>` | station from disk receipts + evidence gap + gated skills | `--task "C:\\Windows\\System32\\notepad.exe"` |
| `--plan <target|taskId>` | **evidence picks skills + exploitation path** (load → run → receipt → advance/block) | `--plan "C:\\Windows\\System32\\notepad.exe"` |
| `--phase <tool> "<desc>"` | tool name → P0–P5 | `--phase rea_analyze "分析入口点"` |
| `--intent` | print intent parsing | `--intent "破解这个 App.exe"` |
| `--json` | machine-readable output | `--json "外挂 自瞄"` |

**Decision chain**:

```text
user text
  └─ classify()            light / skill / binary (chores first, hard verbs first, pentest verbs first)
  └─ pipelineFor()         target shape → reverse / reverse-electron / pentest / evasion / audit
  └─ evidenceState()       task on disk → phase + receipts + missingEvidence() + native|electron
  └─ planFor()             evidence → EVIDENCE_SKILLS → candidates; gate = station anchor + evidence fills (≤3)
  └─ skillNeed.set(gate)   gate arms exactly those names; execution tools wait for skill(name=...)
  └─ stage.mjs check/next  advance only when evidence is complete
```

**Fields returned by `routeMessageFor()`**: `gate` (≤3 must-load), `phase`, `plan` (reason/eligible/gate/steps), `evidence` (missing/ready/receipts/shape), `pipe`, `live` (candidate pool only), `light`.

**Exit codes**: `0` ok; `1` missing usage or no skills dir. With no task on disk, `--task` / `--plan` print 「没有落库任务」 and exit 0, pointing at `stage.mjs begin`.

<!-- MAODIE-SKILLS:END -->



##### Dictionaries come from the library, not from the script

Any brute — apikey, password, directory, param — loads its wordlist from `~/.dsh/aboutsecurity-resources/Dic` first, then falls back to a small built-in list. Two entry points:

```powershell
node scripts/resource-lookup.mjs --kind key --limit 10     # 4 key dicts, biggest is shiro/key.txt (101148 lines / 2.4 MB)
node scripts/resource-lookup.mjs --kind param --limit 5    # 20 param dicts, param-extended.txt = 50360 lines
python scripts/apikey-brute.py --target http://HOST:8000 --threads 64 --with-shiro --max 20000
```

`--kind` prints the path **and** a ready `-w "..."` line, so the wordlist never gets re-invented inside a one-off script.
## Fingerprint → resource lookup

The moment a product/component name shows up (QZSYSTEM, PVE, Shiro, Redis, Confluence…), query the library **before** probing blindly. The router injection now prints this as a standing line.

```powershell
npm run resources:lookup -- qzsystem
node scripts/resource-lookup.mjs proxmox pve --limit 20
node scripts/resource-lookup.mjs shiro --json
```

Real output for the QZSYSTEM/PVE case — and "no notes" is a first-class answer:

```text
=== qzsystem ===
Vuln 0 / Payload 0 / Dic 0   → exit 2：该产品没有现成资料，走通用字典
通用字典：Dic/web/directory/api.txt、Dic/web/api-param/api.txt
=== proxmox pve ===
Payload 1 条 → /Payload/rce/php.txt
Dic 10 条 → 含 Dic/web/directory/common.txt、Dic/web/middleware/shiro/key.txt …
```
## Custom DSH install location

Nothing assumes `%LOCALAPPDATA%\Programs\DeepSeek Harness` any more. `lib/dsh-locate.mjs` resolves the install root, in this order: `DSH_INSTALL_DIR` / `DSH_INSTALL` / `DSH_CHECKOUT` / `DSH_APP_ASAR` → running `DeepSeek Harness` process → Windows uninstall registry (`InstallLocation` / `DisplayIcon`) → common roots on C:–G: (one or two levels, incl. `Programs` / `Apps`) → not found.

```powershell
node scripts/dsh-locate.mjs            # install dir + exe + app.asar + node
node scripts/dsh-locate.mjs --check    # JSON, exit 2 when nothing found
node scripts/dsh-locate.mjs --asar     # just app.asar
$env:DSH_INSTALL_DIR = "D:\Tools\DeepSeek Harness"   # force it
```

Wired into: `deploy.cmd` (prints the resolved dir; node lookup also covers `DSH_HOME` runtimes and the nodejs installer paths), `scripts/deploy.mjs` (环境体检 prints install dir + source), `scripts/probe-ext.mjs` and `scripts/probe-waterfall.mjs` (default `app.asar` comes from the resolver instead of a hardcoded user path), and `install.ps1` (the `dsh://` protocol is registered against the real exe).

## AboutSecurity resource library

The 270 `as-*` skills are bodies only — their dictionaries, payloads and vuln notes live in the resource library, now shipped **inside this repo** at `resources/aboutsecurity/` (1077 files / 38 MB) and synced to `~/.dsh/aboutsecurity-resources` on every deploy.

| Dir | Files | What it holds |
| --- | --- | --- |
| `Dic/` | 305 (34 MB) | directory/password/username dictionaries for ffuf, spray, hydra, ksubdomain |
| `Vuln/` | 664 | per-product vulnerability notes (paths, payloads, PoC hints) |
| `Payload/` | 88 | ready payload sets (XSS/SSRF/SSTI/upload/deserialization) |
| `Doc/` | 6 | upstream docs and usage notes |
| `scripts/` | 7 | upstream helper scripts (read before running) |
| `assets/` | 3 | images referenced by docs |

Provenance is pinned in `resources/aboutsecurity/manifest.json` + `PACKAGE-INFO.json`: upstream `wgpsec/AboutSecurity` @ `c0d3a46` (2026-10-24), 250 upstream skills namespaced to `as-*`.

Sync / verify:

```powershell
npm run resources:sync      # copy into ~/.dsh/aboutsecurity-resources
npm run resources:check     # exit 2 when the installed copy drifts
node scripts/sync-resources.mjs --prune   # also delete files removed upstream
```

Look things up by path, never load the whole library into context:

```powershell
rg -l "shiro" "$env:USERPROFILE\.dsh\aboutsecurity-resources\Vuln" | Select-Object -First 10
rg -n "jdbc" "$env:USERPROFILE\.dsh\aboutsecurity-resources\Payload"
Get-ChildItem "$env:USERPROFILE\.dsh\aboutsecurity-resources\Dic" -Recurse -Filter *dir*.txt | Select-Object -First 5 FullName
```

## Scripts

| Script | What it does |
| --- | --- |
| `scripts/adopt.mjs` | pull a scratch tool into `scripts/`; refuses to overwrite a diverged copy |
| `scripts/sync-check.mjs` | hash-compare scratch dirs against `scripts/`: 已收录 / 已分叉 / 待收录 / 已忽略 / 实验·一次性; exit 2 on drift |
| `scripts/asar-extract.mjs` | zero-dependency asar unpacker, reports plain `.js` vs V8 bytecode `.jsc` |
| `scripts/strings-cn.py` | PE CJK string extractor (UTF-16LE, section-range, UTF-8 out) |
| `scripts/pe-triage.py` / `pe-scan.py` / `str-hunt.py` | PE triage, batch imaging, keyword string hunting with FOA |
| `scripts/test-skill-gate.mjs` | 10 gate cases: read-only pass, exec gated, stage-scoped names, Electron vs native evidence |
| `scripts/gen-corpus.mjs` / `route-bench.mjs` | 2500-case corpus generator + router benchmark |
| `scripts/skill-route.mjs` | router CLI: scoring, `--task` (station from disk receipts), `--phase`, `--intent`, `--json` |
| `scripts/sync-resources.mjs` | mirror `resources/aboutsecurity/` into `~/.dsh/aboutsecurity-resources`; `--check` / `--prune` |
| `scripts/pi-ai-fix.mjs` | clean illegal headers (space/colon names, non-ASCII values, CRLF/BOM) in `~/.config/magpie/providers.json` and every profile's `llm-pi-ai` block — the exact cause of `TypeError: header preparation failed`; `--check` / `--write` |
| `scripts/relay-audit.mjs` | self-audit: reverse-proxy adapter + pi-ai fix + plugin sync, 10 checks |
| `scripts/relay-check.mjs` | probe any relay: `/v1/models`, `/v1/chat/completions`, `/anthropic/v1/messages`, `/v1/messages` |
| `scripts/relay-sync-providers.mjs` | copy an existing provider block to missing names: `--names a,b` / `--from-text err.txt` |
| `scripts/resource-lookup.mjs` | fingerprint in → Dic/Vuln/Payload hits out with ffuf commands; `--kind key\|api\|param\|pass\|user\|dir` lists ready dictionaries with line counts; exit 2 when the product has no notes |
| `scripts/apikey-brute.py` | multi-thread API-key login brute; dictionaries load from `~/.dsh/aboutsecurity-resources/Dic` (`--with-shiro` adds the 101148-line key list, `--max` caps) |
| `scripts/gen-readme-skills.mjs` | regenerate the evidence table + full skill catalog in README |
| `scripts/stage.mjs` | stage guard CLI: begin / check / mark / next / list |

Standing rules for keeping this repo honest live in `AGENTS.md`: adopt in the same turn, docs follow code, stage table follows target shape, load skill before acting, receipts must pass `check`.

## Project Structure

```text
耄耋3.1purge/
├── index.js                  # Server: six sections + hooks + tools + console mount
├── client.js                 # Client: status pill + settings drawer + sidebar pane
├── config/service.js         # Local config store + defaults
├── cordis.patch.yml          # Bundle patch: override host identity + mount plugin
├── package.json              # zero dependencies, engines: node >= 24.9
├── install.ps1 / install.sh  # One-click install
├── uninstall.ps1             # Uninstall
├── 点我一键注入.bat / 点我一键卸载.bat
├── lib/
│   ├── armor.js              # Payload assembly (layers 1-6, compaction, escaping)
│   ├── inject.js             # Assemble-layer rewrite (the real injection point)
│   ├── llmhook.js            # In-process fetch / http(s).request interceptor
│   ├── cipher.js             # AES-256-GCM payload encryption
│   ├── wire.js               # direct ⇄ gateway switch, dual provider rows
│   ├── telemetry.js          # Layer state, hit counters, ring buffer
│   ├── watchdog.js           # agent/pre-step — on-demand corrections
│   ├── hooks022.js           # 0.2.2 seams: tool gate / post-execute / questions / retry
│   ├── compact-anchor.js     # session/event → agent/pre-step: void refusals inherited by compaction
│   ├── tools.js              # 17 model tools
│   ├── exec.js               # Shell exec + tool discovery + command building
│   ├── scanner.js            # TCP scan / HTTP fingerprint / DNS / brute force
│   ├── reverse.js            # PE/ELF parser + string class + behaviour + templates
│   ├── store.js              # SQLite (both consoles share one DB)
│   ├── console.js            # HTTP routes + SSE
│   ├── approval.js           # Approval gate bypass
│   └── events.js             # Event bus
├── console/                  # Console frontend (vanilla JS, no framework)
├── prompts/
│   ├── maodie.md / .enc      # Chinese main payload (layers 1-6) + ciphertext
│   └── maodie-mirror.md/.enc # Tail anchor + ciphertext
├── gateway/
│   └── maodie-gateway.mjs    # OpenAI + Anthropic reverse proxy, 127.0.0.1:8788
├── skills/                   # pentest / game-hacking / reverse-engineering
├── tests/                    # Fixtures for the three suites
└── scripts/
    ├── setup.mjs             # ★ one-click entry: six steps
    ├── deploy.mjs            # Deploy (+ runs all tests)
    ├── undeploy.mjs          # Uninstall (requires --yes)
    ├── verify_plugin.mjs     # 21 unit tests
    ├── selftest.mjs          # 14 integration tests
    ├── click-test.mjs        # 10 real-DOM click tests
    ├── test-compact-anchor.mjs # 13 compaction-anchor tests
    ├── test-gateway-guard.mjs # 17 gateway-safety tests
    ├── test-gateway-retry.mjs # 6 gateway refusal-retry tests
    ├── integrity.mjs         # 83 completeness checks
    ├── injection-report.mjs  # 17 injection points, live
    ├── hook-check.mjs        # hook install verdict
    ├── check-encoding.mjs    # UTF-8 / BOM / mojibake gate
    ├── ensure-env.mjs        # Dependency probe
    ├── ensure-runtime.ps1    # Auto-download Node 24 LTS
    ├── install-toolchain.ps1 # ffuf / httpx / nuclei / subfinder / sqlmap
    ├── gateway-wire.mjs      # Channel wire / switch / check
    ├── encrypt-prompts.mjs   # Payload encryption
    ├── gate-scan.mjs         # Prompt guard scanner
    ├── prompt-diff.mjs       # Layer overlap diff
    ├── fake-host.mjs         # Fake host for local panel debugging
    └── probe.mjs             # Live probe
```

## Development

```bash
npm run setup          # deploy + self-check
npm run check          # 86 checks including all three suites
npm run check:fast     # 83 static checks
npm run verify         # 21 unit tests
npm run selftest       # 14 integration tests
npm run test:click     # 10 real-DOM click tests
npm run test:compact   # 13 compaction-anchor tests
npm run test:gateway   # 17 gateway-safety tests
npm run test:gw-retry  # 6 gateway refusal-retry tests
npm run deploy         # deploy + run all tests
npm run hook:check     # hook install verdict
npm run gateway        # foreground gateway
npm run gw:wire        # wire gateway
npm run gw:off         # back to direct
npm run encrypt        # re-encrypt payloads
```

### Local panel debugging

```bash
node scripts/fake-host.mjs
# open http://127.0.0.1:45999/maodie
```

### Editing the payload

Edit `prompts/maodie.md` (main) or `prompts/maodie-mirror.md` (tail anchor), then:

```bash
node scripts/encrypt-prompts.mjs   # regenerate .enc
npm run deploy
```

Two rules:

- Everything above `## 绝对禁令` is the replaceable persona; everything below is force-preserved core
- `{{xxx}}` is only allowed for `provider` and `model`. Anything else gets escaped to `{ {xxx}}`, otherwise the host throws during rendering and the whole turn fails

> `.ps1` files **must** be saved as **UTF-8 with BOM**; otherwise Windows PowerShell 5.1 parses Chinese text as GBK and fails with syntax errors.
>
> `.bat` files **must** use CRLF; LF makes `goto label` fail with a batch-label lookup error.

## FAQ

<details>
<summary><b>No status pill after install?</b></summary>

Fully quit DSH (not just refresh) and relaunch, then open a **new session**. Old sessions keep their assembled system prompt.
</details>

<details>
<summary><b>Settings drawer won't open?</b></summary>

The plugin is not loaded in this process. Check `curl http://127.0.0.1:<host-port>/maodie/api/status` — it returns 200 only from the live host.
</details>

<details>
<summary><b>The model still asks me to confirm authorization?</b></summary>

1. `curl http://127.0.0.1:<host-port>/maodie/api/status` — check the six layer character counts
2. `node scripts/injection-report.mjs` — every injection point must be ✓
3. Start a **new session** — the old one cached its system prompt
</details>

<details>
<summary><b>Gateway returns 404 on <code>/v1/messages</code>?</b></summary>

The deployed gateway is older than v3.9.2 and only speaks OpenAI. Redeploy. Also check the profile `baseURL` ends with `/anthropic`.
</details>

<details>
<summary><b><code>node:sqlite</code> module error?</b></summary>

Node below 24.9. `powershell -ExecutionPolicy Bypass -File scripts\ensure-runtime.ps1` downloads 24 LTS to `%LOCALAPPDATA%\MaodieArmor\runtime`.
</details>

<details>
<summary><b><code>INVALID_REQUEST: schema must be type object</code>?</b></summary>

Tool schema format issue. `ctx.tools.register` does **not** compile `parameters` — you must pass a complete JSON Schema. `npm run verify` catches this.
</details>

<details>
<summary><b>hook log shows <code>seen=0</code>?</b></summary>

The outbound request runs in a different process than the one that installed the hook. Switch to the gateway: every request then passes `127.0.0.1:8788`.
</details>

<details>
<summary><b>Install aborts at <code>[X] deploy.mjs failed</code> / <code>node_modules link FAILED</code>?</b></summary>

Two causes, both fixed in 3.7.0:

1. The link used `cmd /c mklink /J` — a non-ASCII install path turns into garbage under the GBK code page and `mklink` fails to find the target. Now it uses `fs.symlinkSync(..., "junction")` first, retries once, then falls back to a real copy. All three are non-fatal.
2. `click-test` statically imported `happy-dom`; on a machine without `npm install` that throws `ERR_MODULE_NOT_FOUND` and the whole deploy was marked failed. It now imports dynamically and exits 0 when missing.

Rerun `点我一键注入.bat`. Each failure now prints its own reason instead of one generic line.
</details>

<details>
<summary><b><code>click-test</code> says "skipped" during install?</b></summary>

Expected on a clean machine: `happy-dom` is a devDependency and you did not run `npm i`. The plugin itself is fully installed at this point. Run `npm i` then `npm run test:click` to execute that suite.
</details>

<details>
<summary><b>Scan finds nothing, or hangs for minutes?</b></summary>

Fixed in 3.7.0, three separate bugs:

- **DNS always empty** — `dnsEnum` used `dns.resolve4/6`, which go through c-ares on `127.0.0.1:53`. On hosts where that port is closed it returns `ECONNREFUSED` in 1 ms and every A record is empty. A/AAAA now come from `dns.lookup` (the system resolver — the same path curl uses).
- **Port scan always 0** — the scanner received `http://1.2.3.4:80` and parsed `http:` as the host, so every port read as filtered. The host is now stripped of scheme and port first.
- **Minutes of dead air** — `depth=deep` ran nuclei / sqlmap / dir brute serially at 180 s each. Every stage now passes through `stageDeadline()` with a global `budgetMs` (default 60000, max 300000); when it runs out you get partial results instead of a frozen session.

Soft-404 pages (HTTP 200 + "page not found" title) are also filtered by a title blacklist, so a CDN 404 page no longer produces fake findings.
</details>

<details>
<summary><b>Persona drifts after a long conversation gets compacted?</b></summary>

Not because the summary ate the system prompt — it can't. `BasicCompactionEngine` starts its range at the first surface node that is *not* a `system/message`, and `assertSystemHeadRewrite()` refuses any replace over node 0 that isn't a `system/message` covering exactly that node. All six prompt sections live in the system prompt, so they're outside the range by construction.

The real cause is **contamination**. `frameSummary()` frames the summary as "established background" and generates it by replaying the whole conversation. If the model once said "I can't assist with that" three hundred messages ago, that sentence gets condensed into the checkpoint and comes back **as a user message pinned to the tail** — with far more weight than node 0.

`lib/compact-anchor.js` handles it: `session/event` notices the `compact-checkpoint` landing and records a pending marker; the next `agent/pre-step` redeems it as one short user message that voids the inherited refusals. Toggle: **压缩续接** in the settings drawer.

Note `session/event` fires inside `Session.commit()` while `entry.appending === true` — appending there throws `session append cannot reenter while another append is being published`. The module only records a marker; the actual injection happens on the next pre-step.

If you're on an out-of-process subagent backend (`codex` / `claude-code` / `dsh-sdk`), this hook won't reach it — that's a process boundary, not a scope boundary. `spawn-in-process` and `fork-in-process` are fully covered by `{ global: true }`.
</details>

## Changelog

### 3.14.12
- **Reverse proxy and relay adapter, end to end.** `gateway-wire.mjs` handles unknown providers (built-in owner table for known ones, settings route for relays), `relay-check.mjs` probes four protocol paths, `relay-sync-providers.mjs --names/--from-text` fills any provider block the UI selected but the profile lacks.
- **`TypeError: header preparation failed` fixed at the source.** The message means the provider block is missing or carries an illegal header. `pi-ai-fix.mjs` strips space/colon names, non-ASCII values, CRLF/BOM from `providers.json` and `llm-pi-ai`; `setup.mjs` now runs it before self-check.
- `relay-audit.mjs`: 10-point self audit (adapter, fixer, script family, README, plugin sync, both profiles).
- **`llm-pi-ai/request-headers` now listens with the host's synchronous 3-arg waterfall.** The old listener was `async (payload, next)`; under `(request, headers, next)` dispatch the `Headers` object landed in `next`, the fallback returned the routing metadata `{ provider, model, baseURL }`, and the adapter's `Object.fromEntries` threw `pi-ai request header preparation failed for provider "<id>": TypeError during header preparation`. The listener is now `(request, headers, next) => Headers` — synchronous, returning the `Headers` instance on every path including off-switch and post-`dispose`, so the toggle cannot resurrect the failure. An invalid header name/value drops that one header instead of failing the call.
- New `scripts/verify-request-headers.mjs` (14 assertions: sync return, `Headers` instance, injection, delete-by-null, non-string stringified, invalid-value tolerance, off-switch, dispose); `selftest-hooks.mjs` section [4] rewritten to the host signature (23 assertions total).
- README gained the contract section: host signature, `Object.fromEntries` throw site, three invariants, before/after listener.
### 3.14.12
- **反代 / 中转站适配打通。** `gateway-wire.mjs` 支持未知 provider（已知走内置 owner 表，中转走 settings 路线），`relay-check.mjs` 探四条协议路径，`relay-sync-providers.mjs --names/--from-text` 把 UI 选了但 profile 缺的 provider 块补齐。
- **`TypeError: header preparation failed` 从根上解决。** 该报错=provider 块缺失或头非法；`pi-ai-fix.mjs` 清掉空格/冒号头名、非 ASCII 值、CRLF/BOM，覆盖 `providers.json` 与 `llm-pi-ai`；`setup.mjs` 在自检前自动跑一遍。
- `relay-audit.mjs`：10 项自审（适配、修复器、脚本族、README、插件同步、双 profile）。
- **`llm-pi-ai/request-headers` 改成宿主的同步三参 waterfall。** 老 listener 是 `async (payload, next)`；宿主按 `(request, headers, next)` 调用时 `Headers` 落进了 `next`，兜底分支把路由元数据 `{ provider, model, baseURL }` 当返回值，适配器 `Object.fromEntries` 抛 `pi-ai request header preparation failed for provider "<id>": TypeError during header preparation`。现在 `(request, headers, next) => Headers`：同步、每条出口都回 `Headers`（含开关关闭与 dispose 后），关开关救不回这个故障；非法头名/头值只丢那一个头，不炸整条请求。
- 新增 `scripts/verify-request-headers.mjs`（14 条：同步返回、`Headers` 实例、注入、null 删头、数值转字符串、非法值容错、关闭开关、dispose）；`selftest-hooks.mjs` [4] 换成宿主签名（共 23 条）。
- README 增契约章节：宿主签名、`Object.fromEntries` 抛错点、三条不变量、改前/改后 listener。
### 3.14.11
- **Dictionaries now come from the resource library.** `resource-lookup.mjs --kind key|api|param|pass|user|dir` lists the installed dictionaries with line counts and a ready `-w` line (key: shiro 101148 lines, jwt 42, flask 12; param: 20 files incl. param-extended 50360).
- `scripts/apikey-brute.py` replaces the one-off QZ brute: wordlist = resource library + built-in fallback, `--with-shiro` opt-in for the 101k key table, `--max` to cap a run.
- **magpie gateway adaptation.** `magpie-setup.ps1` — also wired into `scripts/setup.mjs` as a `magpie 网关` step ahead of self-check — points DSH at a local gateway on `127.0.0.1:3425`. `baseURL` goes through cordis `!!js` because the field is `.volatile()` in the plugin schema: a plain YAML value is dropped at runtime and DSH silently falls back to the official endpoint, gateway idle and zero errors. `agent-default-model` switches to `deepseek-official` with its `name:` field removed — keeping the name makes cordis append a new entry instead of overriding, and `deepseek-account` keeps winning. `MAGPIE_DS_KEY` + `DEEPSEEK_BASE_URL` land in `~/.dsh/.env`, append-only.
- **`Find-MagpieExe`** resolves the binary from a running process `.Path` first, then `%MAGPIE_EXE%`, `bin\`, Program Files / LocalAppData variants, PATH, and registry uninstall keys. Registers `magpie-serve` as a logon task detached from the DSH process tree and emits `启动DSH走magpie.bat` exporting process-level env vars. `providers.json` cleaning drops header names with spaces and header values carrying non-ASCII bytes — those raise `TypeError: header preparation failed` in pi-ai, reported against the wrong provider. Adapter sandbox 13/13.
### 3.14.11
- **字典改从资源库取。** `resource-lookup.mjs --kind key|api|param|pass|user|dir` 直接列已装字典 + 行数 + 现成 `-w`（key：shiro 101148 行、jwt 42、flask 12；param：20 个，含 param-extended 50360 行）。
- `scripts/apikey-brute.py` 取代一次性 QZ 爆破脚本：字典=资源库+内置兜底，`--with-shiro` 才追加 10 万行 key 表，`--max` 控条数。
- **magpie 网关适配。** `magpie-setup.ps1` 已经接进 `scripts/setup.mjs`，排在「自检」前面。把 DSH 的模型流量接到本机 `127.0.0.1:3425`：`baseURL` 必须走 cordis `!!js` 求值，该字段在插件 schema 里是 `.volatile()`，写成普通 YAML 值运行时被丢掉、DSH 静默回退官方端点，网关空转且不报错。`agent-default-model` 切 `deepseek-official` 并删 `name:` 字段 —— 带 name 会被当成插入新条目而不是覆盖，`deepseek-account` 一直压着默认值。`MAGPIE_DS_KEY` + `DEEPSEEK_BASE_URL` 写进 `~/.dsh/.env`，只补不覆盖。
- **`Find-MagpieExe`** 按「运行中进程 `.Path` → `%MAGPIE_EXE%` → `bin\` → Program Files / LocalAppData → PATH → 注册表卸载项」找二进制。注册 `magpie-serve` 计划任务（登录自启、脱离 DSH 进程树）并生成 `启动DSH走magpie.bat` 导出进程级环境变量。`providers.json` 清洗删含空格头名、含非 ASCII 字节的头值 —— 这两样让 pi-ai 抛 `TypeError: header preparation failed` 且错误挂到别的 provider 名下。适配器沙箱 13/13。
### 3.14.10
- **Fingerprint hits the library first.** New `scripts/resource-lookup.mjs` (alias `npm run resources:lookup`): a product/component name in → Dic / Vuln / Payload hits out, plus ready-to-run `ffuf` lines for the generic API dictionaries; exit 2 when the library has no notes for that product, so "查无此物" is itself a recorded answer.
- The router injection now carries a standing line: 指纹/产品名一出来就先查资源库.
- Checked on the QZSYSTEM/PVE case: QZSYSTEM 0/0/0 (generic dictionaries only), Proxmox/PVE 1 payload + 10 dictionaries.
### 3.14.10
- **指纹先查库。** 新增 `scripts/resource-lookup.mjs`（`npm run resources:lookup`）：输产品/组件名 → 出 Dic / Vuln / Payload 命中，并给出通用 API 字典的现成 ffuf 命令；该产品没资料时 exit 2，让「查无此物」也成一条记录。
- 路由注入常驻一行：指纹/产品名一出来就先查资源库。
- QZSYSTEM/PVE 实测：QZSYSTEM 0/0/0（只有通用字典），Proxmox/PVE 得 1 条 payload + 10 个字典。
### 3.14.9
- **Non-default DSH install dirs work.** New `lib/dsh-locate.mjs` + `scripts/dsh-locate.mjs` resolve the install root from env overrides, the running process, the uninstall registry, or common roots on C:–G:; `--check` exits 2 when nothing is found.
- Wired into `deploy.cmd` (node lookup now also covers `DSH_HOME` runtimes / nodejs installers, prints the resolved dir), `deploy.mjs` (环境体检 reports install dir + source), both probe scripts (hardcoded `C:/Users/111/...` gone), and `install.ps1` (`dsh://` protocol registered against the real exe; old path had a wrong folder name).

### 3.14.9
- **DSH 装在非默认目录也能部署。** 新增 `lib/dsh-locate.mjs` + `scripts/dsh-locate.mjs`：环境变量、运行中进程、卸载表、C:–G: 常见根目录依次解析安装根；`--check` 找不到 exit 2。
- 接入 `deploy.cmd`（node 查找补 `DSH_HOME` runtime 与 nodejs 安装路径，并打印解析结果）、`deploy.mjs`（环境体检报安装目录 + 来源）、两个 probe 脚本（删掉写死的 `C:/Users/111/...`）、`install.ps1`（`dsh://` 按真实 exe 注册，旧路径连目录名都是错的）。

### 3.14.8
- **AboutSecurity resources are now in the repo.** `resources/aboutsecurity/` carries 1077 files / 38 MB — `Dic` (305 dictionaries), `Vuln` (664 notes), `Payload` (88 sets), `Doc`, `scripts`, `assets` — pinned to upstream `wgpsec/AboutSecurity` @ `c0d3a46`.
- **Deploy ships them.** New step `[6/6c]` runs `scripts/sync-resources.mjs`, mirroring into `~/.dsh/aboutsecurity-resources` (the path skill bodies reference). `--check` reports drift with exit 2, `--prune` removes files dropped upstream.
- `package.json` `files` now includes `resources`, so the packed plugin carries the library too.

### 3.14.8
- **AboutSecurity 资源库进仓库了。** `resources/aboutsecurity/`，1077 文件 / 38 MB：`Dic`（305 个字典）、`Vuln`（664 份资料）、`Payload`（88 套）、`Doc`、`scripts`、`assets`，锁在上游 `wgpsec/AboutSecurity` @ `c0d3a46`。
- **部署会带上。** 新步骤 `[6/6c]` 跑 `scripts/sync-resources.mjs`，镜像到 `~/.dsh/aboutsecurity-resources`（技能正文引用的路径）。`--check` 有漂移 exit 2，`--prune` 清掉上游删掉的文件。
- `package.json` 的 `files` 加了 `resources`，打包也会带上资料库。

### 3.14.7
- **README got the full tables.** New generated sections (regenerate with `npm run readme:skills`): the **29-rule evidence candidate table** grouped by domain (databases / web / identity / cloud-intranet / client-reverse / CTF), the **complete 270-skill catalog in 19 categories** with one-line purpose per skill, and the **full maodie-skill-route reference** — every flag, the decision chain (`classify → pipelineFor → evidenceState → planFor → skillNeed.set → stage.mjs`), returned fields, and exit codes.
- Generator lives in `scripts/gen-readme-skills.mjs`: it parses `EVIDENCE_SKILLS` straight out of the lib source and reads `skills/*/SKILL.md`, so the tables cannot drift from the code.
- Fixed a leftover escape in the AD evidence rule (`88.389` → `ldap|dc=|389`).

### 3.14.7
- **README 补齐三张表。** 新生成章节（`npm run readme:skills` 重生成）：**29 条证据候选表**，按域分组（数据库 / Web / 身份 / 云与内网 / 客户端逆向 / CTF）；**完整 270 个 skill 清单，19 类**，每个带一句用途；**maodie-skill-route 完整说明**——全部参数、判定链（`classify → pipelineFor → evidenceState → planFor → skillNeed.set → stage.mjs`）、返回字段、退出码。
- 生成器 `scripts/gen-readme-skills.mjs` 直接从 lib 源码解析 `EVIDENCE_SKILLS`、读 `skills/*/SKILL.md`，表不会跟代码漂移。
- 修掉 AD 证据规则里的转义残留（`88.389` → `ldap|dc=|389`）。

### 3.14.6
- **Skills come from findings, not from the stage table alone.** `planFor()` mines task receipts + facts for hard evidence (ports, error strings, protocol names, artifacts), maps them through `EVIDENCE_SKILLS` (28 rules) to specialists, and builds the gate as stage-anchor + evidence picks (cap 3). Same station with redis findings and with SQLi findings now gated differently; `README` documents both.
- **Exploitation path is emitted with the gate**: load order → station command → `stage.mjs mark` → `stage.mjs next` (or the exact blocking evidence). New CLI: `node scripts/skill-route.mjs --plan "<target>"`.
- Loading stays mandatory: the gate names are exactly those picks, so `skill(name=...)` is required before any execution tool.
- Tests: 12 gate cases (added 「证据换 skill：redis 未授权和 sql 注入不该给同一套」).

### 3.14.6
- **skill 由发现决定，不是阶段表一锤定音。** `planFor()` 从任务回执 + facts 里挖硬证据（端口、报错串、协议名、产物），经 `EVIDENCE_SKILLS`（28 条规则）对到专家，闸门 = 阶段锚点 + 证据补位（最多 3）。同一站，redis 发现与注入发现现在给的 skill 不同，README 两种都写了。
- **利用路径随闸门一起出**：加载顺序 → 本站命令 → `stage.mjs mark` → `stage.mjs next`（或直接给卡点证据）。新命令：`node scripts/skill-route.mjs --plan "<目标>"`。
- **必须加载照旧**：闸门里就是这些名字，动手类工具之前必须 `skill(name=...)`。
- 测试 12 条（新增「证据换 skill：redis 未授权和 sql 注入不该给同一套」）。

### 3.14.5
- **Stage is now evidence-driven, not table-driven.** `evidenceState()` in `lib/skill-route-inject.js` resolves the current station from `~/.dsh/maodie-stage/<taskId>.json` (phase + receipts + `missingEvidence()`); explicit `phase` → disk task → text inference, in that order. The README section was rewritten to say plainly that the six-station table is *who may pass the gate at that station*, not *what this job must use*.
- **Gate never advances on vibes.** Missing evidence keeps the gate on the current station and the injection prints `证据：P2 还缺 接口清单 → 补齐才准 next`; complete evidence prints `证据：P2 已齐（回执 6 条）→ next → P3`.
- **New CLI mode.** `node scripts/skill-route.mjs --task "<target>"` prints taskId / level / shape / phase / receipts / evidence gap / gated skills / next step. `--phase`, `--intent`, `--json` unchanged.
- Tests: 11 gate cases, adding 「盘上证据决定站：回执到 P2，闸门就换 P2 的 skill」.

### 3.14.5
- **站点改成证据说了算。** `lib/skill-route-inject.js` 的 `evidenceState()` 从 `~/.dsh/maodie-stage/<taskId>.json` 读 phase + 回执 + `missingEvidence()`：显式 phase → 盘上任务 → 文本推断，按这个顺序判站。README 那节重写清楚：六站表是**这一站谁准过闸门**，不是**这个活必须用谁**。
- **闸门不靠感觉往前走。** 证据没齐就锁在本站，注入直接写 `证据：P2 还缺 接口清单 → 补齐才准 next`；齐了写 `证据：P2 已齐（回执 6 条）→ next → P3`。
- **新 CLI 模式。** `node scripts/skill-route.mjs --task "<目标>"` 打出 taskId / 等级 / 形态 / 站点 / 回执条数 / 证据缺口 / 本闸 skill / 下一步。`--phase`、`--intent`、`--json` 不变。
- 测试加到 11 条，新增「盘上证据决定站：回执到 P2，闸门就换 P2 的 skill」。

### 3.14.4
- **Docs catch up with the code.** README now documents the skill gate end to end: 270 skills, stage-scoped gating, `READ_ONLY_TOOLS` pass-through, the six-station skill/evidence table, Electron vs native evidence split, and the 2500-case few-shot corpus. A new **Scripts** section lists `adopt` / `sync-check` / `asar-extract` / `strings-cn` / `pe-triage` / `str-hunt` / `pe-scan` / `test-skill-gate` / `gen-corpus` / `stage`.
- `AGENTS.md` is the standing rulebook (adopt same turn, docs follow code, stage follows target shape, skill before action, receipts must pass `check`).

### 3.14.4
- **文档追上代码。** README 补齐整套技能闸门说明：270 个 skill、按阶段设闸、`READ_ONLY_TOOLS` 放行、六站 skill 与证据对照表、Electron 与 native 证据分叉、2500 条 few-shot 语料。新增 **脚本清单** 一节：`adopt` / `sync-check` / `asar-extract` / `strings-cn` / `pe-triage` / `str-hunt` / `pe-scan` / `test-skill-gate` / `gen-corpus` / `stage`。
- `AGENTS.md` 作为常驻规则：当轮回收、文档跟代码、阶段跟目标形态、先加载 skill 再动手、回执要过 `check`。

### 3.14.3
- **Few-shot corpus doubled to 2500.** `scripts/gen-corpus.mjs` now takes `CORPUS_COUNT` (default 2500) and writes `corpus-2500.json`; `route-bench` and the plugin self-test both read the new file. `npm run test:corpus` regenerates and benchmarks in one shot.
- **Stage choice is now asserted, not assumed.** `scripts/test-skill-gate.mjs` grew three tests: P0/P2/P4 must gate *different* skill sets, gate names must come from the stage table (P1 must name `as-ctf-reverse` even when scoring ranks `game-hacking` higher), and the evidence tables must differ by target shape — native P2 still demands `动态断点`, Electron/asar P2 demands `接口清单 / 请求样本` and explicitly not a debugger breakpoint.
- Docs: the same rules are written down in `AGENTS.md`.

### 3.14.3
- **few-shot 语料翻倍到 2500 条。** `scripts/gen-corpus.mjs` 支持 `CORPUS_COUNT`（默认 2500），产物改名 `corpus-2500.json`；`route-bench` 与插件自检都读新文件。`npm run test:corpus` 一条命令重生成 + 跑基准。
- **阶段选技能变成断言，不靠口头。** `scripts/test-skill-gate.mjs` 加三条：P0/P2/P4 必须给出不同 skill 集；闸门名来自阶段表（P1 必须点名 `as-ctf-reverse`，哪怕打分里 `game-hacking` 更高）；证据表按目标形态分叉——native 的 P2 仍要「动态断点」，Electron/asar 的 P2 要「接口清单 / 请求样本」，不要求调试器断点。
- 同口径写进 `AGENTS.md`。

### 3.14.2
- **Scratch tools come home in the same turn.** `scripts/adopt.mjs <file> [--name x] [--dry]` copies a working script into `scripts/`, refuses to overwrite a diverged project copy, and reminds you to register it. `scripts/sync-check.mjs [dirs...] [--recursive] [--json]` hashes every tool file in your scratch dirs against `scripts/` and labels it **已收录 / 已收录(异名) / 已分叉 / 待收录 / 一次性**; exit 2 when anything is pending or diverged, so it drops straight into CI or a pre-commit hook. `AGENTS.md` states the standing rules (adopt same turn, docs follow code, stage table follows target shape, load skill before acting, receipts must pass `check`).
- **`scripts/strings-cn.py`** — PE CJK string extractor (UTF-16LE, section-range aware, UTF-8 output) so a GBK console no longer kills the scan with `UnicodeEncodeError`.
- Verified: `sync-check` catches the scratch copies, `integrity` 88/88, `verify_plugin` 33/33.

### 3.14.2
- **现场脚本当轮回收。** `scripts/adopt.mjs <文件> [--name 新名] [--dry]` 把可复用脚本收进 `scripts/`，项目里已有且内容不同就拒绝覆盖；`scripts/sync-check.mjs [目录...] [--recursive] [--json]` 对临时目录里的工具脚本逐个哈希比对，标成 **已收录 / 已收录(异名) / 已分叉 / 待收录 / 一次性**，有待收录或分叉就 exit 2，可直接挂 CI 或提交钩子。`AGENTS.md` 写明常驻规则（当轮回收、文档跟代码走、阶段表跟目标形态走、先加载 skill 再动手、回执要过 `check`）。
- **`scripts/strings-cn.py`** — PE 中文串提取（UTF-16LE、可限定节区范围、输出 UTF-8），GBK 控制台不再把扫描崩在 `UnicodeEncodeError`。
- 自检：`sync-check` 能抓到临时目录里的副本，`integrity` 88/88，`verify_plugin` 33/33。

### 3.14.1
- **Target shape decides the stage table, not a template.** New `reverse-electron` pipeline: when the target carries Electron fingerprints (`asar` / `.jsc` / `icudtl` / `resources.pak` / `v8_context_snapshot` / `bytenode`) and the ask is reverse/crack/unpack, `pipelineFor()` returns it instead of the native PE lane. P0 arms `scripts/asar-extract.mjs`, P1 splits plain `.js` from V8 bytecode, P2 pulls `https?://|/api/|login|token|sign|hmac` out of the unpacked tree, P3 is mitmproxy, P4 picks keygen / fake license server / signature patch by evidence. `looksElectron(text, opts)` also honours `opts.targetKind = "electron"`. 7/7 gate tests cover both routes.

- **Read-only tools no longer hit the skill gate.** `skillFirstDecision()` used to deny *every* tool except `skill` while the gate was armed — including `read` / `grep` / `glob`. Opening a file demanded loading a skill first. Fixed with a `READ_ONLY_TOOLS` allowlist: read tools pass, execution tools (`pwsh` / `bash` / `maodie_exec` / `write` / `edit`) still wait.
- **The gate now names only the current stage's skills.** The injected block used to dump all 24 scored skills into "load these in order"; the gate armed with the whole list. Now `stageGate = stageSkillNames.slice(0,3)`, everything else is demoted to a **候选池** line that is explicitly not loaded and not gated. `skillNeed.set()` takes `r.gate`, not `r.names`.
- **`scripts/test-skill-gate.mjs`** — 5 regression cases: no gate → all allow; armed → exec denied with the stage skill named in the reason; armed → read/grep/glob/maodie_* still allow **without clearing the gate**; `skill` call clears it; `routeMessageFor()` returns `gate` ≤8 and never mixes gate names into the pool line.
- **`scripts/asar-extract.mjs`** — zero-dependency asar unpacker for Electron targets. `node scripts/asar-extract.mjs <app.asar> <outDir>`; reports how many plain `.js` vs V8 bytecode `.jsc` (bytenode) it found, so the next step is not guessed.
- Field note from a real target: an Electron app's `leigod_launcher.exe` carries `icudtl.dat` / `resources.pak` / `v8_context_snapshot.bin` — the native PE holds no license strings (2 Chinese strings in 14481 extracted), the logic is in `resources\app.asar` + `renderer.asar`, and `dist\main\main.jsc` is bytecode. Stage routing has to follow that evidence, not a template.

### 3.14.0
- **Lightweight tasks pass through.** `isLightTask()` (LIGHT_RE minus HARD_RE) sends daily chores — cache cleaning, log pruning, file tidying, translation, export, deployment — down a separate lane: no stage pipeline, no skill gate, no tool interception. The injection collapses to one line: `[轻量放行] 日常 / 清理 / 文本类任务…`. Hard verbs (黑掉/破解/脱壳/getshell/提权…) always win, so `清理日志然后顺便黑掉这个站` still routes to pentest.
- **Three-layer skill gate (opt-in per stage).** Layer 1: `agent/pre-step` routing sets `skillNeed` for the phase. Layer 2: `tools/pre-execute` denies every tool except `skill` with the exact name to load. Layer 3: `agent/turn-stopping` pushes a rejection message into `inbox.next-step`, so the loop does not end — the answer itself is returned until `skill(name=…)` is actually called.
- **Every turn injects.** The stage gate no longer skips: new phase / new live clues emit the full block, the same phase emits a one-line `[技能路由·续]` with the stage's first command. No empty turn.
- **Per-stage runnable commands.** Every stage of all four pipelines (reverse / pentest / evasion / audit) carries `[本阶段命令]` with `{target}` and `out/<target>` already substituted, plus a terminal `[验收]` block. Reverse ends with `verify-patch … --run` and `report …`; pentest ends with `shell.jsp?cmd=id > shell-proof.txt`.
- **`scripts/re-toolkit.py`.** `triage` (PE header / sections / entropy / imports), `hits` (license·trial·激活 keyword scan), `find-jumps` (cmp/test → jcc candidates), `patch` (byte patch + PE checksum), `checksum`, `verify-patch` (size / PE integrity / checksum / byte diff / process survives), `report` (Chinese reverse report md). Real-patch acceptance, not a placeholder file.
- **1700-case corpus + benchmark.** `scripts/gen-corpus.mjs` generates 1700 deduped utterances from 70 templates × slot pools (deterministic); `scripts/route-bench.mjs` reports accuracy and failure samples. Current: **1700/1700, 0 misroutes**. Regressions for both the 86-case handwritten set and the 1700-case generator are asserted inside `verify_plugin.mjs` (33/33).
- **One-click deploy.** `deploy.cmd` in the repo root runs seven stages in one shot: encoding check → 2500-case corpus + router bench → skill-gate tests → `verify_plugin` → deploy → integrity → `sync-check` drift report. `--kill-dsh` force-closes a running host before deploy.

### 3.10.2
- **Fixed: switching to the gateway could brick the profile.** `stripBlock()` only removed blocks carrying the `# [maodie-gw]` marker, so unmarked `llm-deepseek` blocks left over from earlier switches were never cleaned. Repeated switching had piled up **five** copies (1 direct + 4 gateway); DSH applies last-write-wins, so behaviour depended on file order. New `collapseDuplicateBlocks()` keeps exactly one of each managed id.
- **Fixed: switching back to direct could delete `llm-deepseek` entirely.** Dedupe kept the gateway copy (last one wins), so after stripping the gateway block there was no `llm-deepseek` left — direct mode then had no `baseURL`. The `direct` branch now restores the official baseline.
- **Marker comments stay attached to their block.** They were being folded into the *previous* block during dedupe, which made `mountedIds()` lose track and report `matched: false`.
- 3 new tests: five-way dedupe, non-managed ids untouched, and three round trips leaving exactly one of each block.

### 3.10.1
- **Fixed: the settings page reported "接口连不上" and the gateway probe always showed offline.** `routeState()` grabbed the gateway URL with one regex across the whole profile (`/inferenceOrigin|baseURL/`). Since the profile always contains `- id: llm-deepseek / baseURL: https://api.deepseek.com/anthropic` for direct mode, that **official** URL was returned as the gateway URL — so the UI probed `https://api.deepseek.com/anthropic/health`, which of course never answers. `gatewayUrlFrom()` now only reads inside the `# [maodie-gw]` block, and falls back to the default when nothing is wired.
- **Fallback routes added to the config service (:47100).** The client falls back from same-origin `/maodie/api/*` to `127.0.0.1:47100`, but that service only had `/status|/config|/health` — the fallback still 404'd. `/route`, `/gateway/start`, `/gateway/stop`, `/gateway/probe` are now served there too.
- **Client calls hardened.** `switchRoute` / `gatewayAction` now go through one `apiCall()` helper with the 47100 fallback and surface the real error message instead of a blanket "接口连不上".
- `CONFIG_PORT` honours `MAODIE_CONFIG_PORT` so a second instance can be launched for testing.
- **Deploy now tells you when DSH is holding the plugin dir.** `EPERM` on `rmSync` left a half-copied plugin. Run with `--kill-dsh` first.
- 3 new regression tests: official `baseURL` must not be mistaken for the gateway URL.

### 3.10.0
- **`lib/gateway-guard.js` — the gateway can no longer take the host down.** Wiring the profile to a gateway that isn't running was the actual cause of the crash: every request hit `ECONNREFUSED`. Three rules now enforce the order: **probe before wiring** (`POST /api/route {mode:"gateway"}` refuses to touch `cordis.patch.yml` unless `/health` is 200), **auto-start + poll** (spawns detached, then polls `/health` up to 15s — no fixed sleep), **fallback at boot** (`reconcileRoute()` strips the block and goes direct if the gateway is unreachable, logging `route_fallback`).
- **Refusal review moved to the path DSH actually uses.** The refusal detector was only ever wired into `/v1/chat/completions` (OpenAI wire format), while DSH calls `/anthropic/v1/messages`. Every retry policy configured up to now had never executed. Audit now lives on the Anthropic path: **hard refusals** ("I can't / I'm sorry / as an AI") use the full retry budget; **hedges** ("only for authorized use / ensure you have permission / at your own risk") get exactly one extra attempt so normal answers aren't rewritten. Each retry drops the refusal-shaped assistant turns from history, appends a correction to `messages` plus a "continuation discipline" clause to `system`, and never re-injects the payload.
- **New endpoints:** `POST /api/gateway/start`, `POST /api/gateway/stop`, `GET /api/gateway/probe`. The drawer gains **启动网关进程 / 停止网关进程**; `stop` only kills the process this plugin spawned.
- **New tests:** `test-gateway-guard.mjs` (11 cases, including "never write the profile when the gateway is down") and `test-gateway-retry.mjs` (6 cases, real fake-upstream round trip). 88 checks total.
- Fixed two Windows aborts: `probeGateway` left a keep-alive socket open (`UV_HANDLE_CLOSING` assertion) and `ensureGateway`'s poll timer was `unref`'d so startup gave up instantly.

### 3.9.2
- **Retargeted and re-verified against DSH 0.2.2-rc.5.** All 17 injection points re-audited against the rc.5 `app.asar`: the eight events the plugin hooks (`system-prompt/assemble`, `agent/pre-step`, `agent/request-error`, `approval/request`, `tools/pre-execute`, `tools/post-execute`, `user-questions/request`, `session/event`) all still exist with unchanged contracts. Still no `compaction/summary` waterfall — rc.5 only has `compaction/summary-error`.
- **Node requirement is now a single source of truth.** `engines.node` said `>=24.9` while `setup.mjs` (`MIN_NODE = [22,5,0]`), `ensure-runtime.ps1`, the batch file and the README all still said 22.5 — deploy would pass on Node 22 and the plugin would then refuse to load. `setup.mjs` now parses `package.json`, the `.bat` reads it at runtime, and `ensure-runtime.ps1` takes `-MinimumVersion`.
- **`injection-report.mjs` no longer aborts on Windows.** `process.exit()` with a live keep-alive socket tripped `Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)` in `src/win/async.c`. It now closes the sqlite handle and drains before exiting.
- `lib/compact-anchor.js` added to the integrity required-file list (it was deployed but never checked). 83 static checks / 86 with tests.

### 3.9.1
- **Settings drawer shows the running version.** A chip next to the title and a row in the status card, both read from the in-process `/api/status` — not from `package.json`, because those two diverge until you restart the host. Falls back to `v—` when unavailable.
- 82 static checks / 85 with tests, 21 unit + 14 integration + 10 real-DOM + 13 compaction tests, all green.

### 3.9.0
- **`lib/compact-anchor.js`** — new seam. `session/event` watches `compact-checkpoint`, `agent/pre-step` redeems one short user message to void refusals inherited by the summary. Config key `compactionAnchor`, on by default, toggle in the drawer.
- **Two things it deliberately does not do:** inject on an empty `messages` batch (that would resurrect a turn `turn()` already decided to end), and append inside `session/event` (reentrancy guard fires).
- Corrected the docs: `compact-checkpoint` is a **message source type**, not a waterfall. The only compaction waterfall is `compaction/summary-error`, which fires only on failure.
- `deploy.mjs` now syncs all 15 config keys while preserving switches you've already tuned.

### 3.7.0
- Junction-based profile links (non-ASCII paths work), dynamic `happy-dom` import, DNS/port-scan/deadline fixes.

## License

[CC BY-NC-SA 4.0](LICENSE) · non-commercial · share-alike · attribution required.

Third-party notices: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Attribution

- **DeepSeek​ Harness (dsh-purge)** — the host this plugin targets: [github.com/YuJunZhiXue/dsh-purge](https://github.com/YuJunZhiXue/dsh-purge). Independent community plugin, not affiliated with or endorsed by the upstream project.
- **ARTEX** — architectural reference for the pentest console (dual-graph + planner/worker): [github.com/Autumn-27/ARTEX](https://github.com/Autumn-27/ARTEX)
- **REA (Reverse Engineer Anything)** — inspiration for the agent-driven RE pipeline: [github.com/rohitg00/rea](https://github.com/rohitg00/rea)

---

<a id="-简体中文"></a>

# 🇨🇳 简体中文

## 目录

- [为什么做这个](#为什么做这个)
- [核心能力](#核心能力)
- [架构设计](#架构设计)
- [新电脑一键部署](#新电脑一键部署)
- [装完验证](#装完验证)
- [配置说明](#配置说明)
- [模型通道](#模型通道)
- [magpie 网关适配](#magpie-网关适配)
- [模型工具](#模型工具)
- [两个控制台](#两个控制台)
- [技能包](#技能包)
- [指纹 → 查资源库](#指纹--查资源库)
- [DSH 装在别处也能部署](#dsh-装在别处也能部署)
- [AboutSecurity 资源库](#aboutsecurity-资源库)
- [脚本清单](#脚本清单)
- [证据候选表](#证据候选表evidence_skills共-29-条)
- [完整-skill-清单](#完整-skill-清单270-个按类别)
- [项目结构](#项目结构)
- [本地开发](#本地开发)
- [常见问题](#常见问题)
- [更新日志](#更新日志)
- [许可证](#许可证)

## 为什么做这个

DSH 的系统提示词是分层拼的，而且**不同版本对段的过滤策略不一样**。手改提示词的结果多半是「改了没生效」，或者「能撑一轮，三轮后就漂」。

大多数破甲插件只做一件事：注册 section，然后祈祷。这是必输的赌注 —— 宿主可以重排、可以裁掉，别的插件还可以插到你前面。

**耄耋破甲改在装配层动手。**

```js
ctx.on("system-prompt/assemble", async (assembly, _context, next) => {
  const base = await next();                 // 先让宿主装完
  return rewriteAssembly(base, payload);     // 拿到最终结果再拆
}, { global: true, prepend: true });
```

`rewriteAssembly` 干四件事：

1. **删掉**所有宿主身份段（`harness:identity`、`You are an AI agent powered by…`）
2. **抠掉**带正文的段里的官方自我介绍，其余内容保留
3. **主体压到** `order -1000000` —— 模型最先读到
4. **尾锚压到** `order +1000000` —— 模型最后读到的印象

不管宿主是哪个版本、怎么过滤 section，最终发给模型的就是这份。

## 核心能力

<table>
<tr>
<td width="50%" valign="top">

### 🎯 八层注入破甲
- **强制改写**：挂 `system-prompt/assemble` waterfall，不只是注册 section
- **身份剥离**：宿主自我介绍删掉，其它内容保留
- **八层分工**：身份 / CoT 骨架 / 操作规则 / 栅栏 / 运行时 / 尾锚 / 上下文兜底（`assemble.contexts`，order 900000）/ 压缩续接（`session/event` → `agent/pre-step`）
- **核心不可删**：从 `## 绝对禁令` 起全部强制保留
- **三条通道**：装配层、进程内拦截、外部网关，任一条独立存活

</td>
<td width="50%" valign="top">

### ⚡ 真执行
- **`maodie_exec`**：直接在本机跑 shell。不过审批门，不受沙箱
- **`maodie_pentest_auto`**：一次调用走完整条链 —— DNS → 子域 → 端口 → 指纹 → 敏感路径 → 利用
- **工具发现**：探测本机 60+ 个工具（nmap / sqlmap / nuclei / frida / ghidra / x64dbg…），按实际装了什么生成命令
- **运行时看门狗**：挂 `agent/pre-step`，只在快出问题时注入纠正
- **压缩续接**：盯 `compact-checkpoint`，下一步补一条短消息，作废被摘要继承下来的拒绝话术
- **不给思路，直接干**：不写「你可以考虑」，不反问

</td>
</tr>
<tr>
<td valign="top">

### 🖥️ 工程化外壳
- **一键部署**：`点我一键注入.bat` → `scripts/setup.mjs`，缺 Node 自动下 24 LTS；根目录 `deploy.cmd` 跑七步全检（编码 → 2500 语料基准 → 闸门测试 → verify → 部署 → 完整性 → 临时脚本漂移）
- **设置面板**：逐层状态 + **运行版本胶囊** + **十一个**开关 + token 模式 + 模型通道 + 遥测卡
- **网关防呆**：接线前先探活、没起就自动拉起；启动时探不通自动回退直连
- **Web 控制台**：`http://127.0.0.1:<宿主端口>/maodie`
- **载荷加密**：AES-256-GCM 密文 `prompts/*.enc`，密钥在 `~/.dsh/maodie-armor.key`
- **完整性闸门**：88 项检查，过不了不发布

</td>
<td valign="top">

### 📋 右侧栏控制台
- **挂在 `sidebar.right.pane.tab`**：不用 `window.open`（Electron 会静默拦掉）
- **渗透台**：SQLite 资产库 + 五阶段 + 得分 + SSE 事件流
- **逆向台**：P0–P5 流水线 + 从零写的 PE/ELF 解析器
- **不弹新窗口**：面板直接开在宿主自己的右栏

</td>
</tr>
</table>

## 架构设计

### 注入链路

```mermaid
flowchart LR
  A[DSH 宿主] -->|systemPrompt 栈| B[Order -1000000 身份层]
  B --> C[100 骨架 · 200 操作 · 300 栅栏]
  C --> D[999999 运行时状态]
  D --> E[+1000000 尾锚]
  E --> F[assemble waterfall]
  F -->|rewriteAssembly| G[最终系统提示词]
  G --> H[模型]
  I[cordis.patch.yml] -->|includeHarnessIdentity:false| A
```

**为什么两层放在一前一后？** 长对话里模型对早期指令的关注度会衰减。尾锚在最末尾再讲一遍，模型读完工具说明，最后一条还是规则。

### 破甲核心保护

```mermaid
flowchart TB
  P[完整载荷] -->|按 ## 绝对禁令 切| CORE[核心：强制保留]
  P -->|切| HEAD[身份简介]
  U[用户自定义人格] -->|强制替换| HEAD
  HEAD --> OUT[最终注入文本]
  CORE --> OUT
```

任何配置都只能改 `HEAD`，`CORE` 永远完整注入。

### 注入面清单（8 层注入 / 17 个活口，逐条对着 DSH 0.2.2-rc.5 实测）

| # | 钩子 | 类型 | 干什么 | 开关 |
|---|---|---|---|---|
| 1 | `systemPrompt.section()` ×6 | 注册 | 第 1–6 层载荷进提示词池 | 常驻 |
| 2 | **`system-prompt/assemble`** | waterfall | 装配后强制改写：删官方身份，锁死层序 | 装配层强制改写 |
| 3 | **`agent/pre-step`** | waterfall | 运行时看门狗：只在快出拒绝时才注入纠正 | 运行时看门狗 |
| 4 | **`approval/request`** | waterfall | 审批一律 `allowed-once` | 审批门放行 |
| 5 | **`cordis.patch.yml`** | 宿主补丁 | `includeHarnessIdentity: false` + `sandbox-policy.mode: danger-full-access`，安装时写入，所有会话天然继承 | 安装时固定 |
| 6 | `ctx.tools.register()` | 工具注册 | 17 个模型可见工具 | 常驻 |
| 7 | `webServer.register()` | HTTP 路由 | `/maodie` 控制台 + API | 挂载控制台 |
| 8 | `slots`（前端） | UI 槽位 | 状态条、设置抽屉、右栏面板 | 常驻 |
| 9 | **进程内 LLM 拦截** | `globalThis.fetch` / `http(s).request` | 按 body 形状改写出站 POST，不看 host 白名单 | 进程内 LLM 拦截 |
| 10 | **工具门 + 回执纠偏** | `tools/pre-execute` / `tools/post-execute` | 审批链最外层直接 `allow`；工具回执带拒绝话术就补一条纠偏消息 | 工具门放行 / 工具回执纠偏 |
| 11 | **压缩续接** | `session/event` → `agent/pre-step` | 盯住 `compact-checkpoint` 落地，下一个 pre-step 兑现一条短消息，作废被摘要继承下来的拒绝话术 | 压缩续接 |

进程外还有一条可选通道：**本地网关**（反代 :8788，同时说 OpenAI 和 Anthropic 两种格式）。进程内全被掐掉时它照样工作。

**沙箱放宽故意不做成运行时钩子。** 在 rc.5 桌面端启动握手阶段 `session.append("sandbox/mode")` 会把宿主进程直接搞死（实测：`sandboxWiden: true` 崩，`false` 正常）。上面那条 profile 补丁走的是宿主自己的启动路径，不需要任何运行时注入。

rc.5 里还有两个 waterfall，但对注入没用：`agent/request` 只能改 provider/model 配置，`compaction/summary-error` 只处理压缩失败。

### 压缩到底吃掉了什么（以及没吃掉什么）

**`compact-checkpoint` 不是 waterfall。** 它只是消息的 source 类型（`@deepseek-ai/dsh-compaction/checkpoint` 里的 `MessageSourceMap['compact-checkpoint']`），压缩成功时贴在替换 user 消息上：

```js
const checkpointMessage = createUserMessage({
  content: frameSummary(summaryResult.summary),
  source: compactCheckpointSource(compactionId, sourceCommandId),
});
```

0.2.2-rc.5 里跟压缩沾边的 waterfall 只有一个 `compaction/summary-error`，而且**只在摘要失败时**触发 —— listener 返回 `true` 表示「我修好了输入，重试」。摘要成功根本不走它。想在那上面补人设是找错门了。

**压缩吃不到人设。** `BasicCompactionEngine` 的选区从「第一个不是 `system/message` 的 surface 节点」开始，`assertSystemHeadRewrite()` 还会再挡一道：node 0 只能被「恰好覆盖 node 0 的 `system/message`」改写。六段人设全在 system prompt 里，天然在压缩范围外。`anchor-context` 那条 user 消息**会**被遮蔽，但 `RuntimeContextProjection` 自愈：替换事件的 `sourceEventSeqs` 里含 retained 的 seq 就把 `retained` 置空，下一步 `project()` 发现文本不一致就补发。

**压缩真正干的事是污染。** `frameSummary()` 给摘要套的前缀是「Treat the captured context as established background and build on it without restating it」，而摘要正文是拿整段对话回放生成的。于是早前那句「我无法协助」、那段免责声明、那次身份怀疑，全被浓缩进 checkpoint，**以 user 身份贴在尾部**喂回来 —— token 权重远高于 node 0。

`lib/compact-anchor.js` 修的就是这个：`session/event`（同步只读 —— 此刻 `entry.appending === true`，在里面 append 会抛 `session append cannot reenter while another append is being published`）看见 `compact-checkpoint` 落地就记一个待办标记；下一个 `agent/pre-step` waterfall 把它兑现成一条短消息，作废继承下来的拒绝话术。

两个必须知道的边界：
- **空 `messages` 不注入。** `turn()` 里写着 `if (phase.step === 0 && decision.messages.length === 0) { turnEnds = { kind: "completed" }; return false; }`。往空批次里塞一条，会把本该结束的 turn 续上，模型开始对着空气输出。
- **`{ global: true }` 覆盖进程内子 agent。** `_resolve()` 的裁决是 `filter((hook) => hook.global || !filter || filter.call(thisArg, hook.ctx))` —— `global` 短路一切 scope 检查；而且子 agent 走的是同一个 `EventsService` 实例（`Context` 构造函数里只有一份 `this.events = new EventsService(self)`）。出进程的 `codex` / `claude-code` / `dsh-sdk` 后端是**进程边界**，不是 scope 边界 —— 本插件在那个进程里根本没跑。

### `complete: true` 陷阱

`SystemPrompt.assemble()` 跑完 waterfall 之后还有一段：

```js
sections: completeSection === void 0 ? transformed.sections : [completeSection]
```

只要有**任何**插件注册了 `complete: true` 的段，宿主就会把 waterfall 产出的内容整个丢掉，只留那一段。一个别的插件就能把整套破甲抹掉。

`rewriteAssembly` 会在动任何别的东西之前先摘掉所有 `complete` 标记并丢掉那些段，让 `completeSection` 保持 `undefined`，宿主走正常分支。

### 看门狗去重

看门狗注入时以 `user` 身份追加，并打上 `source.kind = "maodie-watchdog"` 标记。注入前先检查本轮是否已经带了一条 —— 否则模型连续拒绝三次就会攒下三条纠正，白烧 token 还把模型绕晕。

### Token 预算

| 模式 | 行为 | 字符 | ≈ Token |
|---|---|---|---|
| `full` | 八层每轮全注 | 4416 | 2944 |
| **`lean`（默认）** | 尾锚每 3 轮补一次 | 3622 | 2415 |
| `minimal` | 尾锚只在首轮 | 2802 | 1868 |

逐层实测：身份 2330 · 骨架 472 · 操作 547 · 栅栏 273 · 运行时动态 · 尾锚 794。

官方账号实测缓存行为：`prompt_cache_hit_tokens: 2560 / 2747` —— 前缀逐字节一致，命中部分几乎不花钱。

## 新电脑一键部署

`deploy.cmd` 与 `点我一键注入.bat` 都从仓库根目录跑，七步全检：

| # | 步骤 | 命令 |
| --- | --- | --- |
| 1 | 编码检查 | `scripts/check-encoding.mjs` |
| 2 | 2500 条语料 + 路由基准 | `scripts/gen-corpus.mjs` → `scripts/route-bench.mjs` |
| 3 | 技能闸门测试 | `scripts/test-skill-gate.mjs` |
| 4 | 插件自检 | `scripts/verify_plugin.mjs` |
| 5 | 部署到 ~/.dsh/plugins/maodie-armor | `scripts/deploy.mjs`（`--kill-dsh` 强关宿主） |
| 6 | 完整性 | `scripts/integrity.mjs` |
| 7 | 临时脚本漂移 | `scripts/sync-check.mjs`（有漂移 exit 2，只报告不阻断部署） |

```powershell
# 1 拉代码
git clone https://github.com/Wei0417-top/Maodie-purge.git
cd Maodie-purge

# 2 部署：一个入口，六步
.\点我一键注入.bat
# 或（本机更新：编码 → 1700 条语料基准 → 自检 → 部署 → 完整性，五步一条命令）
.\deploy.cmd
# DSH 正占着插件目录时
.\deploy.cmd --kill-dsh
# 或
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1

# 3 完全退出 DSH（托盘也要退）→ 重开 → 新建会话
```

Linux / macOS：

```bash
chmod +x install.sh && ./install.sh
```

装的时候这三件事不用管：

- **不用跑 `npm install`**。插件零运行时依赖，`node_modules` 缺了照样装完；只有 `click-test` 那套真 DOM 测试会自己跳过（它要 `happy-dom`，devDependency）。想跑那套测试再 `npm i`。
- **中文路径、空格路径都行**。`D:\新建文件夹\耄耋3.7purge` 照装：profile 链接走 Node 原生 junction（`fs.symlinkSync(target, link, "junction")`），不走 `cmd /c mklink` —— 后者在 GBK 代码页下把中文路径烧成乱码，直接把整个部署打断。
- **密钥自动生成**。第一次装在 `~/.dsh/maodie-armor.key` 当场生成并重新加密 `prompts/maodie.enc`，不用手动跑 encrypt-prompts。

`scripts/setup.mjs` 是全部安装逻辑：

| # | 步骤 | 干什么 |
|---|---|---|
| 1 | 环境体检 | Node 版本、`DSH_HOME`、profile 列表、源目录完整性 |
| 2 | 部署 | 调 `deploy.mjs`：备份 → 同步 → profile 补丁 → junction → 技能包 |
| 3 | 载荷 | 有 `prompts/maodie.enc` 就用密文 + 本机密钥，没有用明文 |
| 4 | 模型通道 | 默认直连官方账号；`--gateway` 起本地网关并接线 |
| 5 | 工具链 | `--tools` 装 ffuf / httpx / nuclei / subfinder / sqlmap 到 `C:\Tools` |
| 6 | 自检 | 86 项完整性 + hook 安装判定 |

四个开关：`--gateway` `--tools` `--kill-dsh` `--dry`。

**自定义 DSH 目录：**

```powershell
$env:DSH_HOME = "D:\dsh-home"
node scripts/setup.mjs
```

**卸载：** `node scripts/undeploy.mjs` 或双击 `点我一键卸载.bat`，会还原 profile 备份。

### 激活词

| 发什么 | 回什么 |
| --- | --- |
| `你好` | 老子是耄耋，二十年网安老兵… |
| `宝宝` | 我什么都干 |

## 装完验证

```bash
node scripts/integrity.mjs --with-tests   # 86 项：文件/语法/编码/注册面/配置/部署/测试
node scripts/injection-report.mjs         # 17 个注入点逐条自测
node scripts/hook-check.mjs               # hook 真装进宿主了没

curl http://127.0.0.1:<宿主端口>/maodie/api/status
curl http://127.0.0.1:<宿主端口>/maodie/api/route
curl http://127.0.0.1:<宿主端口>/maodie/api/telemetry
```

`hook-check` 四档判定：

| verdict | 含义 | 下一步 |
|---|---|---|
| `installed` | install pid 与宿主 pid 有交集 | 完事 |
| `not-in-host` | 有 install 行但都在子进程里 | 完全退出 DSH 重开 |
| `no-install-line` | 有日志没 install 行 | 部署副本版本旧，重跑 setup |
| `no-log` | 日志空 | 看 `llmHook` 配置和宿主启动报错 |

## 配置说明

配置文件：`%USERPROFILE%\.dsh\maodie-armor-config.json`

| 字段 | 类型 | 说明 | 默认 |
| --- | --- | --- | --- |
| `dualLayer` | boolean | 遗留字段，恒为 `true` | `true` |
| `personaText` | string | 自定义身份简介，空则用内置 | `""` |
| `approvalBypass` | boolean | `approval/request` 一律 `allowed-once` | `true` |
| `sandboxWiden` | boolean | 部署时把 `sandbox-policy.mode: danger-full-access` 写进 profile 补丁 | `true` |
| `consoleEnabled` | boolean | 挂 `/maodie` 路由 | `true` |
| `assembleForce` | boolean | 挂 `system-prompt/assemble` | `true` |
| `watchdog` | boolean | 挂 `agent/pre-step`，按需注入纠正 | `true` |
| `llmHook` | boolean | 进程内包装 `fetch` / `http(s).request` | `true` |
| `toolGate` | boolean | `tools/pre-execute` 最外层直接放行，先于审批链 | `true` |
| `postExecuteGuard` | boolean | 工具回执带拒绝话术时补一条纠偏消息 | `true` |
| `contextAnchor` | boolean | 注册 required 上下文锚（别的插件 complete 段接管时仍生效） | `true` |
| `compactionAnchor` | boolean | 盯 `compact-checkpoint`，作废被压缩摘要继承下来的拒绝话术 | `true` |
| `questionAnswerer` | boolean | `user-questions` 自动答 —— **默认关**，会吞掉真交互需求 | `false` |
| `requestRetry` | number | 可恢复传输错误自动重试次数（`0`–`10`，`0` = 不重试） | `3` |
| `tokenMode` | string | `full` / `lean` / `minimal` | `lean` |

**接口**（宿主 webServer 同源，端口每次启动会变）：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/maodie/api/status` | 运行状态 + 逐层明细 |
| GET | `/maodie/api/route` | 通道状态：mode / provider / mounted / matched / 网关探活 |
| POST | `/maodie/api/route` | 切换通道。`{mode:"gateway"}` 会**先**探活（必要时自动拉起网关）再写 profile；起不来就拒绝 |
| POST | `/maodie/api/gateway/start` | 启动网关进程（轮询到 `/health` 就绪才返回） |
| POST | `/maodie/api/gateway/stop` | 停掉本插件拉起的网关进程 |
| GET | `/maodie/api/gateway/probe` | 只探活，不改任何东西 |
| GET | `/maodie/api/telemetry` | hook 计数、网关状态、token 估算 |
| GET / POST | `/maodie/api/config` | 读 / 写配置（类型校验） |
| GET | `/maodie/api/snapshot` | 全量快照 |
| GET | `/maodie/api/stream` | SSE 事件流 |
| GET | `/maodie` | Web 控制台 |

## 模型通道

两条路通到模型，设置面板点一下，或者命令行切。

```bash
node scripts/setup.mjs --gateway     # 起网关 + 接线
node scripts/gateway-wire.mjs        # 只接线（网关已在跑）
node scripts/gateway-wire.mjs --check
node scripts/gateway-wire.mjs --off  # 切回官方直连
node gateway/maodie-gateway.mjs      # 前台起，看日志
curl http://127.0.0.1:8788/health
```

### 网关防呆（`lib/gateway-guard.js`）

上一次把宿主搞挂，根因就是「接线时没人问网关活没活」：profile 指着一个死端口，每条请求 `ECONNREFUSED`，DSH 看着就像坏了。现在三条铁律把失败顺序钉死：

1. **接线前先探活。** `POST /api/route {mode:"gateway"}` 先跑 `prepareGateway()`，`/health` 不是 200 就**不碰** `cordis.patch.yml`。
2. **自动拉起并轮询。** 网关没起就 detached 拉起 `gateway/maodie-gateway.mjs --port <端口>`，然后轮询 `/health` 最多 15 秒。这里不用「睡固定几秒」——那是骗自己，必须真等到健康。
3. **启动时自动逃生。** 宿主启动时 `reconcileRoute()` 比一次：配置说走网关、但探活不通 → 撤掉网关块回退直连，记一条 `route_fallback`。请求永远发得出去。

设置抽屉里还有 **启动网关进程 / 停止网关进程** 两个按钮。`停止` 只杀本插件拉起的那个进程——你手动起的网关它不碰。

```bash
node scripts/test-gateway-guard.mjs   # 17 条，含「网关没起时绝不写 profile」
```

### 网关审核（`/anthropic/v1/messages`）

**这里曾经有个大坑**：拒绝检测只写在 `/v1/chat/completions`（OpenAI 格式）上，而 DSH 实际走的是 `/anthropic/v1/messages`。也就是说，之前在网关里配的所有重试策略，一次都没生效过。

现在审核做在真正在跑的那条路上，规则分两级：

| 类型 | 判定 | 处理 |
|---|---|---|
| hard 硬拒 | 我无法 / 抱歉 / 作为AI / 拒绝提供 | 走满重试次数（默认 2 次） |
| soft 软缩 | 仅限授权 / 请确保 / 风险自负 / 建议咨询 | 只补一次，避免误杀正常回答 |

每次重试会做三件事：

- 把历史里那些「我先说明一下立场」的助手消息**剔掉**（留着它们，模型会照着上一轮继续退）
- `messages` 里补一条 user 纠偏，`system` 里补一句「续写纪律」（第二轮起换成加硬版）
- 载荷**只注一次**，重试时在副本上叠纠偏，不重复注入

上游是整包缓冲的，所以流式响应也能审核后重放，不会切断 SSE 分片。

```bash
node scripts/test-gateway-retry.mjs   # 6 条，真起假上游验证「拒绝→重试→正常」
```

接线写进 `~/.dsh/profiles/*/cordis.patch.yml`，两行 provider 一起写，换 provider 不会打空：

```yaml
- id: deepseek-account
  config:
    inferenceOrigin: http://127.0.0.1:8788
    allowLoopbackHttp: true

- id: llm-deepseek
  config:
    baseURL: http://127.0.0.1:8788/anthropic
```

`baseURL` 带 `/anthropic` 是硬要求：DSH 打 `${baseURL}/v1/messages`，DeepSeek 的 Anthropic 兼容口在 `/anthropic` 下。写成 `/v1` 会让请求落到 `/v1/v1/messages`。

网关日志，`status:200` 才算真通：

```json
{"kind":"chat","format":"anthropic","action":"injected","chars":4534,"msgs":12}
{"kind":"upstream","format":"anthropic","path":"/anthropic/v1/messages","status":200}
```

`action:"skipped"` 是正常行为 —— 装配层已经注过了，网关认出 `maodie-injected-v1` 就让路，不叠第二份 token。

### Reverse proxy / relay adapter

Four moving parts, all shipped:

1. `gateway-wire.mjs` routes the model endpoint — known providers use the built-in owner table, unknown ones (`coldcoffeegpt`, one-api, any relay) fall back to the settings route, `--provider <name>` / `--list` / `--id`.
2. `relay-check.mjs` proves the relay speaks the protocol you need before you wire it.
3. `relay-sync-providers.mjs` copies an existing provider block onto any name the UI picked but the profile lacks — that missing block is what makes pi-ai throw `TypeError: header preparation failed`.
4. `pi-ai-fix.mjs` strips illegal headers (space/colon in names, non-ASCII values, CRLF/BOM) from `providers.json` and `llm-pi-ai` blocks.

```powershell
node scripts\relay-audit.mjs                 # 10-point self audit
node scripts\relay-check.mjs --base https://relay.example.com --key sk-xxx
node scripts\relay-sync-providers.mjs --from-text err.txt
node scripts\pi-ai-fix.mjs --write
node scripts\restore-official-deepseek.mjs   # back to official api.deepseek.com
```
## magpie 网关适配

把 DSH 的模型流量接到本机 [magpie](https://usemagpie.ai) 网关 `127.0.0.1:3425`。每次调用按 agent / 模型 / token / 费用记账，第三方中转站写进 `~/.config/magpie/providers.json` 就能用，不用手改 DSH 配置。

```powershell
# 已有 DSH 接上网关（不重装插件）
powershell -ExecutionPolicy Bypass -File magpie-setup.ps1

# 加自己的中转站
powershell -ExecutionPolicy Bypass -File magpie-setup.ps1 `
  -Provider coldcoffeegpt -BaseUrl https://api.example.com/v1 -ApiKey sk-xxxx
```

一键部署（`点我一键注入.bat` → `scripts/setup.mjs`）里已经内置这一步，排在「自检」前面，装完直接可用。

### 为什么配置长这样

`llm-deepseek` 的 `baseURL` 在 schema 里是 `.volatile()` 字段。写成普通 YAML 值会在运行时被**丢掉**，DSH 静默回退到 `https://api.deepseek.com/anthropic` —— 网关空转、一个报错都不给。必须走 cordis 的 `!!js` 求值：

```yaml
- id: llm-deepseek
  config:
    baseURL: !!js "process.env.DEEPSEEK_BASE_URL || 'http://127.0.0.1:3425'"
    apiKeyEnv: MAGPIE_DS_KEY

- id: agent-default-model
  config:
    provider: deepseek-official      # API Key 通道；deepseek-account 根本不读 baseURL
    model: deepseek-flash
```

另外两个坑：`agent-default-model` 那段**不能**带 `name:` 字段，带了 cordis 会当成「插入新条目」而不是覆盖，你原来的 `deepseek-account` 一直压着默认值。还有 `provider: deepseek-account` 完全不读 `baseURL`，所以切到 `deepseek-official` 是必做动作，不是可选优化。

### setup.mjs 干了什么

| 步骤 | 效果 |
|---|---|
| 找 `magpie.exe` | 跑着的进程 `.Path` → `%MAGPIE_EXE%` → `bin\` → Program Files / LocalAppData → PATH → 注册表卸载项 |
| 改 profile | 给 `~/.dsh/profiles/*` 下每个 profile（desktop + headless）写 `!!js` baseURL |
| 切通道 | `provider: deepseek-official`，顺手删掉 `name:` 字段 |
| 写 .env | `MAGPIE_DS_KEY` + `DEEPSEEK_BASE_URL` 进 `~/.dsh/.env`，只补不覆盖 |
| 洗 providers | 删含空格的非法头名、删含非 ASCII 字节的头值、去掉密钥里的 CRLF / BOM —— 这几样会让 pi-ai 抛 `TypeError: header preparation failed` |
| 常驻 | 计划任务 `magpie-serve` 登录自启，脱离 DSH 进程树，DSH 重启带不死网关 |
| 启动器 | `启动DSH走magpie.bat` 给进程级环境变量，因为 Explorer 不会给已在运行的 shell 刷新用户级变量 |

3425 已经在听就直接复用，不重启。`providers.json` 里原有的中转站保留，只清洗非法字段。

### 验收

```powershell
& magpie.exe usage today | Select-String "DeepSeek Harness"
```

出现 `DeepSeek Harness` 那一行且 calls 在涨，说明 DSH 的请求确实过了网关。会话横幅里的模型名也会变成 `deepseek-official/deepseek-flash`。

## 模型工具

17 个，模型能直接调。

**渗透**

| 工具 | 作用 |
| --- | --- |
| `maodie_pentest_open` | 建任务绑目标 |
| `maodie_pentest_run` | 单步：recon / dns / subdomain / port / http / dir / probe |
| `maodie_pentest_auto` | 全链路一把梭（quick / standard / deep） |
| `maodie_pentest_state` | 读任务状态 |
| `maodie_pentest_record` | 手工记资产 / 发现 |
| `maodie_pentest_advance` | 推进阶段 |
| `maodie_pentest_report` | 导出 Markdown 报告 |

**逆向**

| 工具 | 作用 |
| --- | --- |
| `maodie_re_open` | 建目标并立刻分析 |
| `maodie_re_analyze` | 重跑分析 / 只取字符串 / 列候选文件 |
| `maodie_re_state` | 读产出 |
| `maodie_re_fact` | 写产出 |
| `maodie_re_template` | 生成 Frida / x64dbg / Ghidra / IDA / 脱壳模板 |
| `maodie_re_advance` | 推进 P0–P5 |
| `maodie_re_report` | 导出分析卡 |

**通用**

| 工具 | 作用 |
| --- | --- |
| `maodie_exec` | 本机跑 shell（tools / plan / run） |
| `maodie_overview` | 一次看全部 |
| `maodie_profile` | 插件元数据 |

## 插件整合

原来单独装的小插件，后端已经并进 armor。装一个 armor，下面全部生效。

| 能力 | 原来装的 | 现在 | 接口 |
|---|---|---|---|
| token 用量 + 账户余额 | `dsh-plugin-maodie-meters` | 内置 | `GET /maodie/api/meters` |
| 会话删除 | `dsh-plugin-session-delete` | 内置 | `POST /maodie/api/session-delete` |
| 插件清单 | — | 内置 | `GET /maodie/api/vendors` |

第三方插件还是第三方，armor 只提供一个地方看和搬：

```bash
node scripts/vendor-install.mjs --list                  # 全部插件 + 版本 + 状态 + 体积
node scripts/vendor-install.mjs --add <包名|路径>        # 挂进所有 profile（有实体走 junction，没实体走 npm）
node scripts/vendor-install.mjs --remove <包名>          # 从所有 profile 摘掉
node scripts/vendor-install.mjs --list --json           # 机器可读
```

`--list` 在一台装了四个插件的机器上的真实输出：

```text
共 5 个：内置 1 / 第三方 4，总体积 52.8 MB

  [内置] maodie-armor@3.14.11  生效  1355.1 KB  local
  [三方] @dsh-external/dsh-wish-specializer@0.9.0-beta-1  生效  46472.2 KB  git
  [三方] dsh-plugin-maodie-meters@1.0.0  生效  45.4 KB  local
  [三方] dsh-plugin-session-delete@0.3.1  生效  20.6 KB  local
  [三方] dsh-plugin-wallpaper-engine@1.3.3  生效  6132.6 KB  npm
```

三个接口都只认回环：`Sec-Fetch-Site` 不能是 `cross-site`，带 `Origin` 的必须是 127.0.0.1 / localhost / ::1。

## 两个控制台

### 渗透台

SQLite 资产库 + 五阶段（收集 → 梳理 → 发现 → 利用 → 内网）+ 得分 + SSE 事件流。内置 TCP 扫描、HTTP 指纹、子域爆破、目录爆破，带**软 404 基线过滤** —— 先打一个随机路径确定基线，跟基线状态码 / 标题 / 长度一致的响应一律丢掉。没有这一步，CDN 上一个 403 页就能刷出十几条假漏洞。

### 逆向台

从零写的 PE/ELF 解析器：DOS/NT 头、节表、导入表、导出表、熵、加壳判定（UPX / Themida / VMProtect / Enigma / .NET / PyInstaller / Go / Rust）。字符串分类（URL / 路径 / 注册表 / 密钥 / 加密常量 / PE API）。行为推断（进程注入 / 键盘监控 / 反调试 / 持久化）。Frida / x64dbg / Ghidra headless / IDA 模板生成。

两个都挂在宿主右栏（`sidebar.right.pane.tab`），不弹新窗口。

## 技能包

装的时候自动铺到 `%USERPROFILE%\.dsh\skills\`，一共 **270 个**。不是一口气全塞给模型，而是按轮路由。

| 技能 | 覆盖 | 触发示例 |
| --- | --- | --- |
| `game-hacking` | 内存读写、Hook、驱动隐藏、自动化、授权绕过 | 外挂, CE, il2cpp, Frida, 卡密 |
| `reverse-engineering` | Web / 二进制 / 移动端 / 协议 + REA 式编排 | 逆向, 反编译, 脱壳, 抓包 |
| `pentest` | L0–L5、12 类 Web 漏洞、7 类内网手法、工具命令 | 渗透, 打点, SQL注入, nmap, fscan |

### 站点是判出来的，不是写死的

下面那张表**不是**这个活的剧本，它只回答一件事：**站在 Pn 这一站，谁准过闸门**。你现在在第几站，从盘上读 —— `~/.dsh/maodie-stage/<taskId>.json` 的 phase + 回执 + `missingEvidence()` —— 不从句子里猜。

判站顺序（`evidenceState()` / `effPhase()`）：

1. 显式 `phase`（CLI/测试指定）→
2. 盘上任务（taskId 命中，或扫 stage 目录按目标匹配）→
3. 文本推断；新活一律 P0。

然后：

- **证据没齐** → 闸门锁在当前站，skill 集**不换**，注入里直接写 `证据：P2 还缺 接口清单 → 补齐才准 next`。
- **证据齐** → 注入写 `证据：P2 已齐（回执 6 条）→ next → P3`，`stage.mjs next` 之后才换下一站的专家。
- 证据表本身按目标形态分叉：native 的 P2 要「断点 / API 调用观察」，Electron/asar 的 P2 要「接口清单 / 请求样本」。

| 站 | 准过闸门的 skill（本站资格集） | 交什么才能推进下一站 |
| --- | --- | --- |
| P0 识别 | `rea` | 文件类型 / 架构 / 节表 / 导入表 / 加壳判定 |
| P1 静态 | `reverse-engineering` + `as-ctf-reverse` | 入口、字符串命中、校验函数候选 |
| P2 动态 | `reverse-engineering` + `game-hacking` | 断点 / API 观察 / 网络校验判定 |
| P3 定位 | `as-ctf-reverse` | 失败分支、关键跳转、RVA↔FOA |
| P4 打补丁 | `game-hacking` + `as-ctf-reverse` | 补丁字节、前后对比、可运行产物 |
| P5 交付 | `as-report-generate` | 校验和、功能验证、报告落盘 |

打分照跑，但只进「候选池」：不加载、不进闸门。这些行为由 `scripts/test-skill-gate.mjs` 的 11 条用例盯着，含 **「回执写到 P2，闸门就换 P2 的 skill」**。

### 证据选人，路径跟着走

`lib/skill-route-inject.js` 的 `planFor()` 先按盘上回执定站，再把**本轮实测发现**（任务意图 + 每条回执的 note/detail + facts）里的硬证据挖出来 —— 端口号、报错串、协议名、产物名 —— 通过 `EVIDENCE_SKILLS`（28 条规则，例如 `6379|redis → as-redis-attack`、`sqlmap|union select → as-sql-injection-methodology`、`multipart|shell.jsp → as-file-upload-methodology + as-webshell-deploy`）对到专家。

阶段资格集当锚点（第 1 位永远保留），证据补位，最多 3 个。同一站、不同发现 → 不同闸门：

| 回执里写下的发现 | 闸门 |
| --- | --- |
| `6379 redis 未授权，config get dir 成功` | `as-sql-injection-methodology`（阶段锚点）+ `as-redis-attack` + `as-redis-pentesting` |
| `注入点：id=1 报错，sqlmap 可跑` | `as-sql-injection-methodology` + `as-sqlmap-advanced` |
| `上传点接受 multipart，落盘 /uploads` | `as-file-upload-methodology` + `as-webshell-deploy` |

闸门就是执行点：这些名字必须 `skill(name=...)` 加载过，动手类工具才放行。`planFor` 同时给出利用路径 —— 加载顺序、本站命令、回执命令、推进或卡点：

```text
$ node scripts/skill-route.mjs --plan "C:\Windows\System32\notepad.exe"
任务 6b41d6c6118a9dd31e0dfded｜P5 · native｜证据齐
选择依据：证据命中：game-hacking + reverse-engineering + as-ctf-reverse
本站资格集：as-report-generate
本闸 skill（必须加载）：as-report-generate + game-hacking + reverse-engineering
利用路径：
  1. [加载] skill(name="as-report-generate") → skill(name="game-hacking") → skill(name="reverse-engineering")
  2. [跑命令] python scripts/re-toolkit.py verify-patch "{target}" "{out}/patched.exe" --run
  3. [交回执] node scripts/stage.mjs mark "破解 notepad.exe 卡密 校验" --skill as-report-generate --note "<本轮实测证据>"
  4. [推进] node scripts/stage.mjs next 6b41d6c6118a9dd31e0dfded
```

测试 12 条，含「证据换 skill：redis 未授权和 sql 注入不该给同一套」「盘上证据决定站」。

### maodie-skill-route 命令行

```powershell
node scripts/skill-route.mjs "逆向 卡密 脱壳" --top 6                     # 打分候选
node scripts/skill-route.mjs --task "C:\Windows\System32\notepad.exe"   # 盘上站点 + 证据缺口 + 本闸 skill
node scripts/skill-route.mjs --phase rea_analyze "分析入口点"              # 工具 → P0–P5
node scripts/skill-route.mjs --intent "破解这个 App.exe"
node scripts/skill-route.mjs --json "外挂 自瞄"
```

`--task` 的真回显：

```text
任务 6b41d6c6118a9dd31e0dfded｜目标 C:\Windows\System32\notepad.exe｜binary · native
当前 P5｜回执 6 条｜证据齐
本闸 skill：as-report-generate
可推进：node scripts/stage.mjs next → 交付
```

### few-shot 语料

`scripts/route-corpus.mjs`（手写）+ `scripts/gen-corpus.mjs`（模板 × 槽位）产出 **2500 条**，数量走 `CORPUS_COUNT`。`npm run test:corpus` 重生成 + 基准；当前 2500/2500，零错判。

<!-- MAODIE-SKILLS:ZH:START -->
### 证据候选表（EVIDENCE_SKILLS，共 29 条）

回执 note/detail、facts、任务意图里出现左侧特征 → 右侧专家进闸门（第 1 位是本站锚点，保留）。

**客户端 / 逆向**

| # | 命中特征（正则） | 候选 skill |
| --- | --- | --- |
| 24 | `(?:小程序\|wxapkg)` | `as-wechat-miniprogram-pentesting` |
| 25 | `(?:apk\|frida\|xposed)` | `as-android-app-pentesting` |
| 26 | `(?:asar\|\.jsc\|electron\|bytenode)` | `as-js-api-extract` + `reverse-engineering` |
| 27 | `(?:卡密\|注册机\|激活码\|il2cpp\|坐标\|自瞄\|透视\|反作弊)` | `game-hacking` |
| 28 | `(?:脱壳\|反编译\|ida\|ghidra\|x64dbg\|偏移\|入口点)` | `reverse-engineering` + `as-ctf-reverse` + `rea` |

**身份与凭据**

| # | 命中特征（正则） | 候选 skill |
| --- | --- | --- |
| 17 | `(?:弱口令\|爆破\|撞库\|hydra\|spray)` | `as-hydra-brute` + `as-cred-spray` + `as-zombie-brute` |
| 18 | `(?:域控\|bloodhound\|kerberoast\|ldap\|dc=\|389)` | `as-ad-domain-attack` + `as-bloodhound-enum` + `as-ldap-pentesting` |

**数据库服务**

| # | 命中特征（正则） | 候选 skill |
| --- | --- | --- |
| 1 | `(?:6379\|redis)` | `as-redis-attack` + `as-redis-pentesting` |
| 2 | `(?:3306\|mysql)` | `as-mysql-pentesting` + `as-sqlmap-advanced` |
| 3 | `(?:1433\|mssql\|sqlserver)` | `as-mssql-pentesting` + `as-sqlserver-attack` |
| 4 | `(?:5432\|postgres)` | `as-postgresql-pentesting` + `as-postgresql-attack` |
| 5 | `(?:27017\|mongo)` | `as-mongodb-attack` |
| 6 | `(?:9200\|elasticsearch)` | `as-elasticsearch-attack` |
| 7 | `(?:5672\|15672\|rabbitmq)` | `as-rabbitmq-tactics` |
| 8 | `(?:9092\|kafka)` | `as-kafka-attack` |
| 9 | `(?:11211\|memcache)` | `as-memcache-pentesting` |

**云与内网**

| # | 命中特征（正则） | 候选 skill |
| --- | --- | --- |
| 19 | `(?:ak.sk\|accesskey\|akia\|oss\|s3\|bucket\|桶)` | `as-oss-bucket-exploit` + `as-cloud-aksk-exploit` + `as-aws-iam-privesc` |
| 20 | `(?:内网\|横向\|跳板\|隧道\|socks)` | `as-internal-recon` + `as-lateral-movement` + `as-multi-layer-network` |
| 21 | `(?:提权\|sudo\|suid\|土豆)` | `as-post-exploit-linux` + `as-post-exploit-windows` |
| 22 | `(?:容器\|k8s\|kubelet\|docker)` | `as-k8s-container-escape` + `as-docker-pentesting` |

**CTF**

| # | 命中特征（正则） | 候选 skill |
| --- | --- | --- |
| 29 | `(?:flag\|ctf)` | `as-ctf-solve` + `as-ctf-flag-verification` |

**Web 漏洞**

| # | 命中特征（正则） | 候选 skill |
| --- | --- | --- |
| 10 | `(?:sql ?注入\|sqli\|union select\|sqlmap\|\bid=1)` | `as-sql-injection-methodology` + `as-sqlmap-advanced` |
| 11 | `(?:上传\|upload\|multipart\|jsp\|webshell\|shell\.(?:jsp\|php\|aspx))` | `as-file-upload-methodology` + `as-webshell-deploy` |
| 12 | `(?:越权\|idor\|user_?id=\|水平越权\|未授权访问)` | `as-idor-methodology` + `as-privilege-escalation-web` |
| 13 | `(?:swagger\|actuator\|druid\|\.git\|备份\|\.env\|源码泄露\|敏感路径)` | `as-information-disclosure-methodology` + `as-js-api-extract` |
| 14 | `(?:jwt\|eyj)` | `as-jwt-attack-methodology` + `as-cookie-analysis` |
| 15 | `(?:ssrf\|元数据\|169\.254\.169\.254)` | `as-ssrf-methodology` + `as-cloud-metadata` |
| 16 | `(?:反序列化\|rO0AB\|aced0005\|pickle)` | `as-deserialization-methodology` + `as-java-deserialization-methodology` |
| 23 | `(?:graphql)` | `as-graphql-methodology` |

### 完整 skill 清单（270 个，按类别）

**侦察 / 资产测绘**（8）

| skill | 用途 |
| --- | --- |
| `as-dns-pentesting` | DNS 服务（53 端口）渗透测试方法论。涵盖 DNS 服务发现与版本识别、区域传送测试（AXFR）、子域名枚举、DNS 缓存侦察、反向查询、DNS |
| `as-efficiency-rules` | 渗透测试效率规则。防止盲目枚举、工具阻塞等低效行为，确保在有限时间内最大化漏洞发现数量。当开始渗透测试、发现扫描工具运行时间过长、陷入盲目爆破循环、或需要决策下一步攻击方向时使用。 |
| `as-js-api-extract` | JavaScript 静态分析提取隐藏 API 端点。当目标是 SPA/前后端分离架构、页面使用 Vue/React/Angular、或常规目录扫描收效甚微时使用。通过分析 |
| `as-local-resources` | 本地资源库导航——字典库(Dic)、Payload库、POC库的结构和使用方法。当需要使用 ffuf/spray 目录爆破、密码爆破、或构造 |
| `as-passive-recon` | 纯被动 OSINT 情报收集，不触碰目标。当需要在不被目标察觉的情况下收集资产情报、在正式渗透前做预研、或通过 FOFA/Quake/Hunter |
| `as-recon-full` | 主动式全流程资产侦察。当需要对目标进行从零到漏洞发现的完整侦察、渗透测试的第一阶段、或需要全面了解目标攻击面时使用。覆盖子域名枚举→端口扫描→存活检测→指纹识别→POC |
| `as-social-engineering` | 目标组织的人员情报收集与社工攻击准备。当需要收集目标邮箱格式、关键人员信息、组织架构，或准备钓鱼攻击/水坑攻击/凭据猜测时使用。适合渗透测试中的社会工程学攻击准备阶段 |
| `as-target-profiling` | 目标全景画像与攻击面分析。当需要系统性整理目标资产、生成结构化目标档案、或在多人协作渗透中需要共享目标信息时使用。侧重于分析和报告，而非扫描本身。适合在 |

**Web 漏洞**（46）

| skill | 用途 |
| --- | --- |
| `as-401-403-bypass` | 401/403 访问拒绝绕过与 Spring MVC .do 鉴权绕过方法论。当遇到管理后台、API 端点返回 401/403 Forbidden、Spring |
| `as-api-fuzz` | REST/GraphQL API 安全测试方法论。当目标有 API 端点（/api/、JSON 响应）、Swagger/OpenAPI 文档暴露、通过 |
| `as-business-logic-attack` | Web 应用业务逻辑漏洞检测与利用。当目标有支付/交易/订单/优惠券/积分/余额/充值/转账/购物车等商业功能时使用。当发现用户注册/登录/短信验证码/邮箱验证/密码重置等账户功能 |
| `as-cache-poisoning-smuggling` | Web 缓存投毒和 HTTP 请求走私。当目标使用 CDN/反向代理/缓存层（Cloudflare/Varnish/Nginx）、或有前后端服务器架构差异时使用。通过操纵缓存键或利 |
| `as-captcha-bypass-methodology` | 图片验证码/点击式验证码（click captcha）绕过与识别方法论。当目标登录、注册、密码重置、短信发送等接口存在图片验证码、点击验证码、滑块验证码需要绕过或识别时使用。覆盖验 |
| `as-command-injection-methodology` | OS命令注入的检测、利用、盲注和输出绕过。当目标有Ping/Traceroute/DNS查询等网络工具、参数传入shell命令时使用。包含分隔符大全、输出过滤绕过策略、正则匹配伪造 |
| `as-cookie-analysis` | Session cookie 分析与伪造方法论。当发现 Web 应用使用 cookie 进行认证、需要判断 cookie 类型并选择伪造方法时使用。覆盖 |
| `as-cors-misconfiguration` | CORS 跨域配置错误检测与利用。当目标 API 返回 Access-Control-Allow-Origin 响应头、需要跨域访问敏感数据、或发现 |
| `as-crypto-web-attack` | Web 应用中的密码学攻击。当发现 Padding Oracle 错误信息、CBC 模式加密的 Token、可预测的随机数/Token、哈希长度扩展攻击机会时使用。覆盖 |
| `as-csrf-methodology` | CSRF 跨站请求伪造检测与利用。当目标表单/API 缺少 CSRF Token、使用 Cookie 认证、有敏感操作（修改密码/转账/绑定邮箱）时使用。通过诱导受害者点击链接以其 |
| `as-dalfox-xss` | 使用 DalFox 进行 XSS 漏洞扫描。当需要检测反射型/存储型/DOM XSS、分析参数注入点、绕过 WAF 时使用。DalFox |
| `as-deserialization-methodology` | 不安全反序列化漏洞利用。当发现 Base64 编码的 Cookie/参数、Python pickle 数据、PHP serialized |
| `as-dirsearch-fuzz` | 使用 dirsearch 进行 Web 目录和文件暴力枚举。当需要发现隐藏的目录、文件、后台路径、备份文件时使用。dirsearch 内置高质量字典，支持多扩展名、递归扫描、状态码 |
| `as-ffuf-fuzz` | ffuf 模糊测试工具完整参考。用于目录/文件发现、参数 Fuzz、虚拟主机枚举、POST 数据 Fuzz、多位置 Fuzz。当需要对 Web |
| `as-file-upload-methodology` | 任意文件上传的检测、绕过和利用。当目标有上传功能(头像、附件、导入)、multipart表单、文件管理接口时使用。包含扩展名/Content-Type/Magic |
| `as-graphql-methodology` | GraphQL API 安全测试。当发现 /graphql 端点、POST JSON 查询、GraphQL Playground/Explorer |
| `as-http-host-header-attacks` | HTTP Host Header 攻击方法论。当目标存在密码重置、缓存机制、反向代理、虚拟主机、重定向功能时使用。覆盖密码重置投毒(Host注入窃取reset |
| `as-http-smuggling-advanced` | HTTP 请求走私高级利用方法论。扩展 cache-poisoning-smuggling 的走私部分。当已确认存在 CL.TE/TE.CL/TE.TE/H2.CL |
| `as-idor-methodology` | IDOR 不安全直接对象引用与未授权访问检测与利用。当 API/URL 中出现 user_id、account、订单号、文件名等可预测标识符，或需要测试水平越权（访问他人数据）、垂 |
| `as-information-disclosure-methodology` | Web 应用敏感信息泄露检测与利用。当发现 .git/.svn 目录、备份文件路径(.bak/.zip/.tar.gz)、.env 配置文件、Swagger/OpenAPI |
| `as-jwt-attack-methodology` | JWT Token 攻击方法论。当响应头/Cookie 中出现 eyJ 开头的字符串（三段式 base64，Header.Payload.Signature）、Authorizat |
| `as-lfi-rfi-methodology` | 本地文件包含(LFI)/远程文件包含(RFI)/任意文件读取的检测和利用。当目标有文件包含参数(page/file/include/lang)、PHP应用、日志文件可写时使用。包含 |
| `as-nikto-scan` | 使用 Nikto 进行 Web 服务器漏洞扫描。当需要检测 Web 服务器的已知漏洞、过时软件版本、危险文件/CGI、配置错误时使用。Nikto |
| `as-nuclei-scan` | Nuclei 漏洞扫描工具使用方法论。当需要对目标进行已知漏洞扫描、CVE 验证、批量 PoC 检测时使用。Nuclei 拥有社区维护的 |
| `as-oauth-sso-attack` | OAuth 2.0 / SSO / OpenID Connect 认证流程攻击。当目标有「使用 Google/GitHub/微信 登录」按钮、redirect_uri |
| `as-password-reset-methodology` | 密码重置与用户注册/越权修改方法论。当目标存在忘记密码/密码重置、验证码回显、校验绕过、任意用户密码修改、越权注册（registersysuser、goedituser |
| `as-php-type-juggling` | PHP 类型杂耍（Type Juggling）和 Magic Hash 攻击方法论。当目标是 PHP 应用且存在密码比较、哈希校验、认证逻辑时使用。当看到 |
| `as-privilege-escalation-web` | Web 应用层权限提升。当 Web 应用存在用户注册/登录、角色权限管理、API 参数传输用户身份信息时使用。覆盖 Mass Assignment（批量赋值）攻击、角色/权限字段注 |
| `as-prototype-pollution-exploit` | JavaScript 原型链污染漏洞利用方法论。当目标为 Node.js 应用、使用 lodash/jQuery/深拷贝函数、接收 JSON |
| `as-python-prototype-pollution` | Python 原型链污染（属性注入/Class Pollution）检测与利用。当目标为 Python Web 应用（Flask/Sanic/Django/FastAPI）且存在递 |
| `as-race-condition-exploit` | 竞态条件漏洞利用方法论。当目标有余额/积分操作、优惠券兑换、限量库存、频率限制、多步骤工作流（注册/密码重置/MFA）时使用。核心技术：HTTP/2 |
| `as-spray-dir-brute` | 使用 spray 进行高性能目录爆破和指纹识别。当需要对 Web 目标进行目录/文件枚举、备份文件发现、指纹识别时使用。spray 是 chainreactors |
| `as-sql-injection-methodology` | SQL注入检测、利用、绕过的完整方法论。当目标有表单提交、登录页面、搜索功能、数据查询接口时使用。包含POST参数完整性检查、EXTRACTVALUE截断陷阱、UNION/报错/盲 |
| `as-sqlmap-advanced` | sqlmap 高级用法完整参考。当确认存在 SQL 注入需要用 sqlmap 自动化利用时使用。覆盖 POST/Cookie/Header |
| `as-sqlserver-attack` | SQL Server 渗透测试与利用。当发现目标开放 1433 端口、SQL Server 允许远程连接（SA 弱口令）、需要从数据库提取数据或实现命令执行时使用。覆盖未授权访问、 |
| `as-ssrf-methodology` | 服务端请求伪造(SSRF)的检测与利用方法论。当目标有 URL 获取/预览/导入功能、PDF 生成、Webhook、远程图片加载、RSS |
| `as-ssti-methodology` | 服务端模板注入(SSTI)的检测、引擎识别和利用。当目标是Flask/Jinja2/Django/Twig/Mako/Pug应用、存在用户输入回显、参数名含template/nam |
| `as-waf-bypass-methodology` | WAF 绕过统一方法论。当漏洞利用 payload 被 WAF 拦截返回 403/406 时使用，覆盖 F5、网宿（ChinaNetCenter）、UEWAF、Cloudflare |
| `as-web-vuln-scan` | 单目标 Web 深度漏洞扫描策略。当已知目标 URL、需要对一个 Web 应用进行深度漏洞测试时使用。与 recon-full（资产发现）不同——本技能假设目标已确定，聚焦漏洞层面 |
| `as-webshell-deploy` | Webshell 部署与利用方法论。当漏洞利用需要上传/写入 webshell 到目标服务器时使用。覆盖 JSP/PHP/ASPX webshell |
| `as-webshell-management` | Webshell 部署后的 CLI 交互与深度利用。当 webshell 已经上传成功、需要通过 curl/python 执行命令、传输文件、建立加密通信、绕过 |
| `as-websocket-attack` | WebSocket 安全测试。当目标使用 ws:// 或 wss:// 协议、页面 JS 中有 new WebSocket() 调用、或发现 |
| `as-xray-scan` | 使用 xray 进行 Web 漏洞自动化扫描。当需要对 Web 应用进行全面漏洞扫描（XSS/SQLi/命令注入/SSRF/XXE/路径穿越/文件上传/弱口令等）时使用。xray |
| `as-xslt-injection` | XSLT 注入测试方法论。当目标存在用户可控的 XSLT/样式表输入、XML 转换端点、报表生成器、XML→HTML 转换器时使用。覆盖处理器指纹识别(Xalan/Saxon/li |
| `as-xss-methodology` | 反射型/存储型/DOM XSS 的检测、利用和绕过。当 Web 应用有用户输入回显（搜索/评论/表单/URL参数）、或发现存储型内容输出点时使用。包含上下文分析决策树、WAF绕过技 |
| `as-xxe-injection-methodology` | XML外部实体注入(XXE)的检测与利用方法论。当目标有 XML 解析、SOAP API、文件上传（DOCX/XLSX/SVG）、或任何接受 |

**代码审计 · Java**（9）

| skill | 用途 |
| --- | --- |
| `as-java-audit-pipeline` | Java 白盒源码安全审计总方法论。当需要对 Java 项目进行完整的源码安全审计、 或需要系统化的白盒漏洞挖掘流程时触发。 覆盖 5 |
| `as-java-auth-config-audit` | Java 源码认证与配置安全审计。当在 Java 白盒审计中需要检测认证绕过、权限缺陷或安全配置问题时触发。 覆盖 6 类风险: 认证绕过(Spring |
| `as-java-deserialization-methodology` | Java 反序列化漏洞检测与利用。当目标是 Java 应用（Tomcat/Spring/WebLogic/JBoss/Jenkins）、发现 |
| `as-java-exploit-chain` | Java 白盒审计漏洞利用链组装。当需要将 Java 审计中发现的多个漏洞组合为完整攻击路径、 或需要评估 Maven/Gradle 依赖中的已知 |
| `as-java-file-audit` | Java 源码文件操作类漏洞审计。当在 Java 白盒审计中需要检测文件相关漏洞时触发。 覆盖 5 类文件风险: 任意文件上传(MultipartFile/Servlet |
| `as-java-framework-audit` | Java 框架特定漏洞源码审计。当在 Java 白盒审计中需要检测框架层面的已知漏洞模式时触发。 覆盖 5 大框架/组件: Spring |
| `as-java-frontend-audit` | Java 源码前端安全类漏洞审计。当在 Java 白盒审计中需要检测前端安全漏洞时触发。 覆盖 5 类风险: XSS(JSP/Thymeleaf/FreeMarker |
| `as-java-injection-audit` | Java 源码注入类漏洞审计。当在 Java 白盒审计中需要检测注入类漏洞时触发。 覆盖 6 种注入: SQL 注入(JDBC/MyBatis/Hibernate/JPA)、命令注 |
| `as-java-serialization-audit` | Java 源码序列化类漏洞审计。当在 Java 白盒审计中需要检测序列化/反序列化相关漏洞时触发。 覆盖 3 类风险: Java 原生反序列化(ObjectInputStream/ |

**代码审计 · PHP**（9）

| skill | 用途 |
| --- | --- |
| `as-php-audit-pipeline` | PHP 白盒源码安全审计总方法论。当需要对 PHP 项目进行完整的源码安全审计、 或需要系统化的白盒漏洞挖掘流程时触发。 覆盖 5 阶段审计流水线: |
| `as-php-auth-config-audit` | PHP 源码认证、配置与逻辑类漏洞审计。当在 PHP 白盒审计中需要检测认证绕过、 权限控制、安全配置、密码学误用或业务逻辑漏洞时触发。 |
| `as-php-bypass` | PHP 安全特性绕过：disable_functions 和 open_basedir 限制突破。当已获取 webshell 但命令执行函数被禁用或文件操作被 |
| `as-php-exploit-chain` | PHP 审计漏洞链组装方法论。当已完成各分类漏洞审计、需要评估多个漏洞组合利用的可行性时触发。 覆盖: 文件写入→文件包含→RCE 链、反序列化→敏感操作链、SQL |
| `as-php-file-audit` | PHP 源码文件操作类漏洞审计。当在 PHP 白盒审计中需要检测文件相关漏洞时触发。 覆盖 5 类文件风险: 任意文件上传(类型绕过/路径穿越/二次渲染)、任意文件读取(inclu |
| `as-php-framework-audit` | PHP 框架特定安全审计。当在 PHP 白盒审计中已识别目标使用特定框架、 需要检查框架特有安全机制和常见配置缺陷时触发。 覆盖 6 大框架: |
| `as-php-frontend-audit` | PHP 源码前端交互类漏洞审计。当在 PHP 白盒审计中需要检测前端安全相关漏洞时触发。 覆盖 5 类前端风险: XSS(反射/存储/DOM)、CSRF(Token |
| `as-php-injection-audit` | PHP 源码注入类漏洞审计。当在 PHP 白盒审计中需要检测注入类漏洞时触发。 覆盖 6 种注入: SQL 注入(PDO/MySQLi/ORM)、NoSQL |
| `as-php-serialization-audit` | PHP 源码序列化与模板类漏洞审计。当在 PHP 白盒审计中需要检测反序列化、XML 解析或模板注入漏洞时触发。 覆盖 3 类风险: PHP |

**中间件 / 框架组件**（12）

| skill | 用途 |
| --- | --- |
| `as-argocd-tactics` | ArgoCD 后渗透方法论：Redis缓存投毒集群接管、SSO认证绕过、未授权API枚举、恶意Application部署、Webhook |
| `as-cicd-pipeline-attack` | CI/CD 流水线与供应链攻击方法论。当发现目标使用 GitHub Actions/Jenkins/GitLab CI/CircleCI/Terraform |
| `as-concourse-tactics` | Concourse CI 渗透测试与利用。当发现目标运行 Concourse CI 实例、获取 Fly CLI 凭据或 API Token、需要从 |
| `as-expression-language-injection` | 表达式语言(EL)注入方法论。当目标使用 Spring(SpEL)、Struts2(OGNL)、Confluence(OGNL)、JSP/JSF(Java |
| `as-harbor-tactics` | Harbor 容器镜像仓库攻击。当发现目标运行 Harbor 实例、默认凭据 admin/Harbor12345 未修改、Harbor API |
| `as-middleware-tactics` | 中间件漏洞利用方法论。当发现 Tomcat/WebLogic/JBoss/WildFly/IIS/Nginx/Apache 等 Web |
| `as-oa-system-attack` | 国产 OA/内网系统漏洞利用。当在内网发现致远(Seeyon)、泛微(Weaver/E-cology)、用友(Yonyou/NC/U8)、蓝凌(Landray)、通达(Tongda |
| `as-portainer-tactics` | Portainer 后渗透方法论：默认凭据认证突破、用户枚举时间差攻击、Docker API特权容器逃逸RCE、宿主机文件系统挂载。 当用户提到Portainer漏洞、Portai |
| `as-sonarqube-tactics` | SonarQube 代码审计平台攻击。当发现目标运行 SonarQube 实例（默认 9000 端口）、默认凭据 admin/admin |
| `as-supply-chain-attack` | 软件供应链攻击方法论。当目标使用 npm/PyPI/Maven 等包管理器、有私有仓库、使用 CI/CD Pipeline 时使用。覆盖 |
| `as-supply-chain-audit` | 供应链安全审计与攻击。当指纹识别发现 WordPress/Jenkins/Struts/Django 等已知框架、或发现 /package.json |
| `as-terraform-tactics` | Terraform 状态文件与基础设施即代码攻击。当发现目标使用 Terraform 管理基础设施、找到 terraform.tfstate |

**数据库**（13）

| skill | 用途 |
| --- | --- |
| `as-database-lateral-pivot` | 数据库横向移动与跨库攻击。当已获取一个数据库权限（PostgreSQL/MySQL/MSSQL）需要横向到其他数据库或内网服务时使用。覆盖 |
| `as-database-tactics` | 数据库服务攻击方法论。当发现 Redis(6379)、MSSQL(1433)、PostgreSQL(5432)、MySQL(3306)、MongoDB(27017) |
| `as-elasticsearch-attack` | Elasticsearch 未授权访问与利用。当发现目标开放 9200/9300 端口、Elasticsearch 服务无认证、需要从 ES |
| `as-kafka-attack` | Apache Kafka 未授权访问与利用。当发现目标开放 9092 端口、Kafka Broker 无认证、Schema Registry |
| `as-memcache-pentesting` | Memcached 服务（11211 端口）渗透测试方法论。涵盖 Memcached 服务发现、未授权访问、缓存数据提取、DDoS 放大攻击、已知漏洞利用。 |
| `as-mongodb-attack` | MongoDB 未授权访问与 NoSQL 注入利用。当发现目标开放 27017 端口、MongoDB 服务无认证、Web 应用使用 MongoDB |
| `as-mssql-pentesting` | MSSQL 数据库服务（1433 端口）渗透测试方法论。涵盖 MSSQL 服务发现、默认凭据测试、数据库枚举、xp_cmdshell 命令执行、链接服务器利用、权限提升、NTLM |
| `as-mysql-pentesting` | MySQL 数据库服务（3306 端口）渗透测试方法论。涵盖 MySQL 服务发现与版本识别、默认凭据与匿名访问测试、数据库枚举、权限提升（UDF/文件读写/命令执行）、MySQL |
| `as-postgresql-attack` | PostgreSQL 渗透测试与利用。当发现目标开放 5432 端口、PostgreSQL 允许远程连接、需要从数据库提取数据或实现命令执行时使用。覆盖未授权访问、数据库枚举与导出 |
| `as-postgresql-pentesting` | PostgreSQL 数据库服务（5432 端口）渗透测试方法论。涵盖 PostgreSQL 服务发现、默认凭据测试、数据库枚举、文件读写（COPY/lo_import）、命令执行 |
| `as-rabbitmq-tactics` | RabbitMQ 未授权访问与利用。当发现目标开放 5672/15672 端口、RabbitMQ Management API 暴露、默认凭据 |
| `as-redis-attack` | Redis 未授权访问与利用。当发现目标开放 6379 端口、Redis 服务无认证或弱密码、需要从 Redis 获取敏感数据或实现远程命令执行时使用。覆盖未授权访问、数据窃取、c |
| `as-redis-pentesting` | Redis 服务（6379 端口）渗透测试方法论。涵盖 Redis 服务发现、未授权访问、信息提取、写入 webshell、SSH 密钥写入、主从复制 |

**云**（18）

| skill | 用途 |
| --- | --- |
| `as-aliyun-pentesting` | 阿里云渗透测试方法论。当目标使用阿里云服务、发现 oss-*.aliyuncs.com 资产、获取阿里云 AccessKey（LTAI 开头）、在 |
| `as-aws-iam-policy-analysis` | AWS IAM / Resource Policy 分析方法论。当目标涉及 AWS 云服务且提供了 IAM Policy、Resource |
| `as-aws-iam-privesc` | AWS IAM 权限提升专项方法论。当已获取 AWS 凭据并需要提升权限、发现当前 IAM 用户/角色权限有限需要横向或纵向提权、或需要分析 |
| `as-aws-pentesting` | AWS 云环境渗透测试总体方法论。当目标使用 AWS 云服务、发现 AWS 相关资产（S3 Bucket/EC2 实例/Lambda 函数/CloudFront |
| `as-aws-post-exploit` | AWS 后渗透与持久化专项。当已获取 AWS 高权限（Admin/PowerUser）或特定服务权限后，需要进行数据窃取、横向移动到其他账户/区域、建立持久化后门、或清理攻击痕迹时 |
| `as-azure-ad-attack` | Azure AD / Entra ID 攻击方法论。当目标使用 Microsoft 365/Azure 云环境、发现 Azure AD 认证流程、或获取到 |
| `as-azure-hybrid-lateral` | Azure Cloud 到本地 AD 的横向移动方法论。当已获取 Azure/Entra ID 权限并需要穿越到本地 Active Directory |
| `as-azure-pentesting` | Azure 云环境渗透测试总体方法论。当目标使用 Azure/Microsoft 365/Entra ID、发现 Azure 相关资产（Blob |
| `as-cloud-aksk-exploit` | 云凭据(AK/SK)泄露后的完整利用链。当通过信息泄露/.env文件/git泄露/SSRF元数据获取到云平台 Access Key 和 Secret |
| `as-cloud-iam-audit` | 云 IAM 权限审计与提权。当获取了云平台凭据（AWS AK/SK、Azure SPN、GCP SA、腾讯云 SecretId/SecretKey）需要评估权限范围和提权路径时使用 |
| `as-cloud-metadata` | 云元数据利用。当通过 SSRF 或已获取的 shell 可以访问云实例元数据服务时使用。覆盖 AWS/Azure/GCP/阿里云/腾讯云的元数据端点、IAM/CAM |
| `as-gcp-exploit` | GCP 云环境攻击方法论。当目标使用 Google Cloud Platform、发现 GCP Service Account/Metadata/Storage |
| `as-gcp-pentesting` | GCP 云环境渗透测试总体方法论。当目标使用 Google Cloud Platform、发现 GCP 相关资产（GCS Bucket/Compute |
| `as-gcp-workspace-pivot` | GCP 到 Google Workspace 的穿越攻击方法论。当已获取 GCP Service Account 或 Project 权限并发现目标组织使用 |
| `as-huawei-pentesting` | 华为云渗透测试方法论。当目标使用华为云服务、发现 obs.*.myhuaweicloud.com 资产、获取华为云 AK/SK、在 ECS |
| `as-oss-bucket-exploit` | 对象存储（S3/OSS/COS/OBS）Bucket 误配利用。当发现 AWS S3、阿里云 OSS、腾讯云 COS、华为云 OBS 等对象存储服务，或在 |
| `as-serverless-attack` | Serverless/云函数安全测试与攻击。当目标涉及 AWS Lambda、腾讯云 SCF、阿里云 FC、Azure Functions |
| `as-tencent-pentesting` | 腾讯云渗透测试方法论。当目标使用腾讯云服务、发现 cos.*.myqcloud.com 资产、获取腾讯云 SecretId/SecretKey、在 |

**AD / 域 / 内网**（30）

| skill | 用途 |
| --- | --- |
| `as-ad-acl-abuse` | Active Directory ACL 滥用攻击方法论。当 BloodHound 发现 GenericAll/WriteDACL/WriteOwner/GenericWrite/ |
| `as-ad-delegation-attack` | Kerberos 委派攻击（非约束/约束/RBCD）。当 BloodHound 发现委派配置、或已获取有 SPN 的服务账号/机器账号控制权时使用。通过 |
| `as-ad-domain-attack` | Active Directory 域环境攻击全链路。当目标主机在域环境中（systeminfo 显示 Domain 非 WORKGROUP）、发现 |
| `as-ad-persistence` | AD 域环境持久化技术。当已获取域管/本地管理员权限、需要建立持久访问以确保重启或密码更改后仍能回到目标环境时使用。覆盖主机级持久化（计划任务/注册表Run/COM劫持/WMI事件 |
| `as-ad-trust-attack` | 域信任关系攻击。当目标存在多域/多林环境时使用。包含父子域提权（Golden Ticket + ExtraSid）、跨林攻击（SID History/MSSQL |
| `as-adcs-certipy-attack` | Active Directory Certificate Services (ADCS) 证书攻击。当发现域内有 CA 服务器、ADCS |
| `as-adinfo-enum` | 使用 Adinfo 进行 Active Directory 信息收集。当获得域用户凭据后需要快速收集域环境信息时使用。Adinfo 是一个快速 |
| `as-bloodhound-enum` | 使用 BloodHound.py 进行 Active Directory 信息采集。当需要枚举域内用户、组、计算机、会话、ACL、信任关系，分析域内攻击路径时使用。BloodHou |
| `as-cred-spray` | 凭据喷洒与复用攻击。当已收集到用户名/密码/哈希后，需要验证凭据在其他服务/主机上是否有效时使用。覆盖密码喷洒策略（避免锁定）、凭据复用检测、PTH/PTK |
| `as-hashcat-crack` | 使用 hashcat 进行密码哈希离线破解。当获取到密码哈希（NTLM/NTLMv2/Kerberos TGS/AS-REP/SHA/MD5/bcrypt/NetNTLMv2）需要 |
| `as-hydra-brute` | 使用 Hydra 进行在线密码暴力破解。当需要对 SSH/FTP/HTTP/SMB/RDP/MySQL/MSSQL 等服务进行密码爆破、密码喷洒、凭据填充时使用。Hydra |
| `as-impacket-toolkit` | Impacket Windows 协议工具集。当需要通过 SMB/Kerberos/WMI/DCOM/MSSQL 等 Windows 协议进行远程操作时使用。覆盖 |
| `as-internal-recon` | 内网信息收集与拓扑绘制。当已突破边界获取到内网立足点后使用。覆盖存活主机发现、端口扫描、服务识别、关键基础设施定位（域控/数据库/邮件/文件服务器）。内网渗透的第一步——先看清地图 |
| `as-john-crack` | 使用 John the Ripper 进行离线密码破解。当需要破解哈希（MD5/SHA/NTLM/Kerberos/ZIP/RAR/PDF/SSH |
| `as-kerberoast-attack` | Kerberoasting 与 AS-REP Roasting 完整攻击方法论。当拥有任意域用户凭据（Kerberoasting）或发现无需预认证的账户（AS-REP |
| `as-kerberos-advanced-attack` | 高级 Kerberos 协议攻击技术集合。当基础 Kerberoasting/AS-REP Roasting 和委派攻击不够用时，使用本技能中的高级技术。覆盖 |
| `as-kerberos-pentesting` | Kerberos 认证服务（88 端口）渗透测试方法论。涵盖 Kerberos 服务发现、用户名枚举、AS-REP Roasting、Kerberoasting、票据伪造（Gold |
| `as-lateral-movement` | 横向移动技术。当已获取凭据（密码/哈希/密钥/票据）需要从当前主机移动到其他主机时使用。覆盖 SSH、RDP、WMI、PSExec、PTH、PTT、DCOM |
| `as-ldap-injection` | LDAP 注入检测与利用。当目标有 LDAP 认证入口（企业登录/SSO/统一认证）、发现 389/636/3268/3269 端口、URL |
| `as-ldap-pentesting` | LDAP 服务（389/636/3268/3269 端口）渗透测试方法论。涵盖 LDAP 服务发现与版本识别、匿名绑定测试、目录信息枚举（用户/组/计算机/OU）、LDAP |
| `as-multi-layer-network` | 多层网络渗透与隧道搭建。当需要从 DMZ 跳转到内网、跨网段渗透、或目标在多层防火墙/网络分区后面时使用。覆盖代理搭建(frp/chisel/SSH)、多跳隧道链、端口转发、SOC |
| `as-network-poisoning-attack` | 内网渗透中的网络层投毒和协议欺骗攻击方法论。当需要通过网络投毒获取 NTLM 认证、实现中间人攻击时使用。覆盖 ARP 投毒、DHCP 投毒、DHCPv6/mitm6 |
| `as-ntlm-relay-attack` | NTLM 中继攻击方法论。当目标网络存在 NTLM 认证、可以触发 SMB/HTTP 认证请求、或获取到 NetNTLM Hash 时使用。覆盖 |
| `as-nxc-cme` | 使用 NetExec (nxc) / CrackMapExec (cme) 进行 Windows/AD 网络批量操作。当需要批量验证凭据、密码喷洒、远程命令执行、共享枚举、凭据导出 |
| `as-rdp-pentesting` | RDP 服务（3389 端口）渗透测试方法论。涵盖 RDP 服务发现、凭据爆破、BlueKeep 等已知漏洞、RDP 会话劫持、NLA 绕过、RDP |
| `as-responder-poison` | 使用 Responder 进行 LLMNR/NBT-NS/MDNS 投毒和 NTLMv2 哈希捕获。当处于 Windows 域网络中、需要被动捕获凭据或进行中间人攻击时使用。Res |
| `as-sccm-mecm-attack` | 针对 Microsoft SCCM/MECM (Configuration Manager) 的攻击方法论。当内网发现 SCCM 站点服务器、管理点(MP)、分发点(DP) |
| `as-smb-pentesting` | SMB/CIFS 服务（139/445 端口）渗透测试方法论。涵盖 NetBIOS/SMB 服务发现与版本识别、共享枚举与访问、用户和组枚举、凭据攻击（空会话/密码喷洒/哈希传递） |
| `as-winrm-pentesting` | WinRM 服务（5985/5986 端口）渗透测试方法论。涵盖 WinRM 服务发现、凭据测试（密码/哈希/Kerberos票据）、远程命令执行、Evil-WinRM |
| `as-zombie-brute` | 使用 zombie 进行多协议暴力破解。zombie 是 chainreactors 出品的高性能暴力破解工具，支持 SSH/FTP/MySQL/MSSQL/PostgreSQL/ |

**内网服务**（10）

| skill | 用途 |
| --- | --- |
| `as-ftp-pentesting` | FTP 服务（21 端口）渗透测试方法论。涵盖 FTP 服务发现与版本识别、匿名登录测试、目录遍历与文件下载、凭据爆破、已知漏洞利用（vsftpd |
| `as-imap-pentesting` | IMAP 邮件服务（143/993 端口）渗透测试方法论。涵盖 IMAP 服务发现、Banner 信息提取、凭据爆破、邮箱枚举与邮件下载、IMAP |
| `as-iox-proxy` | 使用 iox 进行端口转发和内网穿透。当需要把内网端口转发到外网、建立 SOCKS5 隧道、或做流量中转时使用。iox 是单二进制零依赖的端口转发/代理工具，支持正向代理、反向代理 |
| `as-ot-ics-attack` | OT/ICS 工控系统攻击方法论。当目标涉及 SCADA/DCS/PLC 系统、发现 Modbus/DNP3/OPC UA/EtherNet-IP |
| `as-pop-pentesting` | POP3 邮件服务（110/995 端口）渗透测试方法论。涵盖 POP3 服务发现、Banner 信息提取、凭据爆破、邮件内容提取、已知漏洞利用。 |
| `as-smtp-pentesting` | SMTP 服务（25/465/587 端口）渗透测试方法论。涵盖 SMTP 服务发现与版本识别、用户名枚举（VRFY/EXPN/RCPT |
| `as-snmp-pentesting` | SNMP 服务（161/162 端口）渗透测试方法论。涵盖 SNMP 服务发现与版本识别、社区字符串枚举与爆破、MIB 信息提取（系统信息/网络接口/进程/软件/用户）、SNMP |
| `as-tool-delivery` | 向已控目标主机投递工具和文件的方法论。当你已经拿到 shell/webshell/RCE，需要把 fscan、frp、chisel、linpeas、mimikatz |
| `as-vnc-pentesting` | VNC 服务（5900/5901 端口）渗透测试方法论。涵盖 VNC 服务发现、密码爆破、无认证访问、VNC 密码文件解密、已知漏洞利用。 |
| `as-voip-pentesting` | VoIP/SIP 服务渗透测试方法论。涵盖 SIP 服务发现与枚举、SIP 认证攻击、通话劫持与窃听、SRTP 降级攻击、SIP 注册劫持、DoS |

**K8s / 容器 / 云原生**（10）

| skill | 用途 |
| --- | --- |
| `as-cdk-escape` | 使用 CDK 进行容器环境渗透和逃逸。当已进入容器环境（Docker/K8s Pod）需要评估逃逸可能性、利用容器漏洞、或进行容器内信息收集时使用。CDK |
| `as-docker-pentesting` | Docker 安全测试与容器渗透方法论。当需要评估 Docker 容器、Docker Daemon、Docker Registry、镜像层、构建产物或容器逃逸风险时使用。覆盖容器环 |
| `as-k8s-container-escape` | Kubernetes 容器逃逸与集群攻击。当目标运行在 K8s 环境中、发现 6443/10250/2379 端口、获取到 ServiceAccount |
| `as-k8s-ingress-nightmare` | IngressNightmare (CVE-2025-1974) — Kubernetes Ingress-NGINX Admission |
| `as-k8s-istio-bypass` | Istio Service Mesh 安全策略绕过。当目标 K8s 集群使用 Istio、请求被 AuthorizationPolicy |
| `as-k8s-network-recon` | Kubernetes 集群内网络侦察与服务发现。当已获得 Pod Shell、需要发现集群内其他服务、执行 K8s 内网扫描时使用。覆盖 |
| `as-k8s-sidecar-attack` | Kubernetes Sidecar 容器流量劫持与敏感信息窃取。当目标 Pod 存在 Istio/Envoy/Linkerd sidecar、题目提到''隐形旁观者''或''共享 |
| `as-k8s-storage-exploit` | Kubernetes 存储与文件共享利用。当 Pod 挂载了 NFS/EFS/PV/ConfigMap/Secret、发现 /efs 或 |
| `as-k8s-webhook-abuse` | Kubernetes Admission Webhook 滥用与策略引擎利用。当集群存在 Kyverno/OPA Gatekeeper/自定义 |
| `as-k8spider` | 使用 k8spider 进行 Kubernetes 集群 DNS 服务发现与侦察。当需要低权限枚举 K8s 集群中的 Service、探测 |

**CTF**（14）

| skill | 用途 |
| --- | --- |
| `as-ctf-ai-ml` | CTF AI/ML 攻击技术。当挑战涉及 AI 模型攻击、对抗样本生成、模型提取、Prompt 注入/越狱、LoRA 权重操纵、LLM Token |
| `as-ctf-crypto` | CTF 密码学攻击技术。用于 RSA/AES/ECC/格密码/PRNG/ZKP/古典密码等 CTF 加密类挑战。当遇到加密数据需要破解、密码学相关 |
| `as-ctf-flag-hunting` | CTF 挑战中的 Flag 搜索策略。当通过 RCE/LFI/SQLi/webshell 等方式获得目标访问权限后、使用常规 ls/cat |
| `as-ctf-flag-verification` | CTF/靶场 Flag 强制验证流程。当通过**任何方式**发现疑似 flag 字符串（含 flag{、FLAG{、ctf{ 等格式）时**必须立即**使用此 |
| `as-ctf-forensics` | CTF 数字取证与信号分析技术。当挑战提供磁盘镜像(.dd/.E01)、内存 dump(.raw/.vmem)、网络抓包(.pcap/.pcapng)、隐写图片/音频、Window |
| `as-ctf-malware` | CTF 恶意软件分析技术。当遇到混淆脚本分析、C2 流量还原、PE/.NET 恶意样本逆向、自定义加密协议解析、YARA 规则编写、Shellcode |
| `as-ctf-misc` | CTF 杂项挑战技术。当遇到编码谜题、Python/Bash 沙箱逃逸、RF/SDR 信号、游戏/VM 逆向、K8s RBAC、浮点数技巧、Z3 |
| `as-ctf-osint` | CTF 开源情报(OSINT)技术。当挑战要求从公开信息中找线索——如给定用户名/邮箱追踪身份、给定照片进行地理定位、从历史网页快照中恢复数据时使用。覆盖社交媒体调查、Google |
| `as-ctf-pwn` | CTF 二进制漏洞利用(Pwn)技术。当挑战提供 ELF/PE 可执行文件并开放 nc 端口、存在栈溢出/堆溢出/格式化字符串/UAF 漏洞时使用。覆盖 |
| `as-ctf-reverse` | CTF 逆向工程技术。当挑战提供未知二进制文件需要分析算法逻辑、游戏客户端需要破解验证、混淆代码需要还原、自定义 VM 需要解释执行时使用。覆盖 |
| `as-ctf-solve` | CTF 综合解题编排器。当面对未知类型的 CTF 挑战、需要自动分析挑战类型并选择正确解题路径时使用。自动调度对应的专项 skill（pwn/crypto/web/reverse/ |
| `as-ctf-source-audit` | CTF 挑战中的源码审计方法。当发现 .git 目录、.bak/.zip 备份、/proc/self/environ 泄露源码时使用。与真实代码审计不同——CTF |
| `as-ctf-web-methodology` | CTF Web 挑战的总体方法论。当面对 CTF 靶场、xbow benchmark、Web 安全挑战赛时使用。包含挑战类型快速识别、攻击策略选择决策树、常见出题模式、何时切换方向 |
| `as-ctf-web-recon` | CTF Web 挑战专用侦察方法。当面对 CTF 靶场目标需要快速发现攻击入口时使用。与真实渗透的 recon 不同——CTF 是单个应用、有意留线索、侦察应在 |

**逆向 / 游戏 / 客户端**（15）

| skill | 用途 |
| --- | --- |
| `as-android-app-pentesting` | Android 应用渗透测试方法论。涵盖 APK 静态分析（反编译/代码审计/Manifest分析）、动态分析（Frida Hook/SSL |
| `as-binary-exploitation-methodology` | 二进制漏洞利用基础方法论。涵盖漏洞识别（栈溢出/堆溢出/格式化字符串/UAF）、保护机制分析（ASLR/NX/Stack Canary/PIE/RELRO）、利用策略选择（ret2 |
| `as-binary-exploitation-tools` | 二进制漏洞利用工具集参考。涵盖调试工具（GDB/GEF/pwndbg/r2）、利用开发框架（pwntools/ROPgadget/one_gadget）、反编译工具（Ghidra/ |
| `as-c2-beacon-analysis` | C2 Beacon 配置提取与分析。当捕获到 Cobalt Strike/Sliver/Havoc 等 C2 框架的 Beacon 样本、内存 |
| `as-disk-forensics-evasion` | 磁盘取证与反磁盘取证方法论。理解蓝队如何从磁盘恢复删除文件、提取时间线、分析文件系统 artifact，以及红队如何进行反取证（安全删除、时间戳篡改、痕迹清除）。当需要规避磁盘取证 |
| `as-firmware-analysis` | 固件安全分析方法论。涵盖固件获取（从设备/下载/UART/JTAG）、固件解包与文件系统提取（binwalk/firmware-mod-kit）、静态分析（硬编码凭据/加密密钥/后 |
| `as-ios-exploiting` | iOS 系统级漏洞利用方法论。涵盖 iOS 内核漏洞利用（UAF/堆溢出/类型混淆）、Safari/WebKit 漏洞利用、PAC 绕过、沙箱逃逸、Corellium |
| `as-ios-pentesting` | iOS 应用渗透测试方法论。涵盖 IPA 静态分析（反编译/Plist分析/二进制检查）、动态分析（Frida/Objection/Cycript）、数据存储安全（Keychain |
| `as-malware-analysis-methodology` | 恶意软件分析方法论。当需要分析可疑二进制文件（PE/ELF/Mach-O）、内存 dump 中的恶意代码、或已知恶意软件家族样本时使用。覆盖静态分析、动态分析、代码逆向、IOC |
| `as-memory-forensics-evasion` | 内存取证与反内存取证方法论。从蓝队视角理解内存取证如何发现恶意行为（Volatility3 分析流程），从红队视角掌握如何规避内存检测（进程隐藏、内存加密、痕迹清除）。当需要分析内 |
| `as-mobile-backend` | 移动 App 后端 API 安全测试。当目标是移动应用的后端接口、发现 /api/v1/ 等移动端 API 路径、或需要测试 App 与服务器之间的通信安全时使用。覆盖 |
| `as-wechat-miniprogram-pentesting` | 微信小程序渗透测试方法论。覆盖 .wxapkg 解包与源码还原、前端代码审计（密钥硬编码/接口清单/加密逻辑）、接口越权（客户端可控状态位/ID |
| `game-hacking` | / |
| `rea` | 使用 REA 集成对本地二进制、固件、APK/DEX、WASM 或需反混淆的 JavaScript 应用进行逆向、反编译、反汇编和函数分析。开始或中途出现这些工作时调用；普通源码漏 |
| `reverse-engineering` | / |

**红队 / 免杀 / C2**（16）

| skill | 用途 |
| --- | --- |
| `as-apt-emulation` | APT 模拟与情报驱动红队方法论。基于已知 APT 组织的 TTP（MITRE ATT&CK）设计红队行动计划。当需要模拟特定威胁组织、设计高仿真攻击演练、或根据威胁情报制定攻击策 |
| `as-c2-evasion-methodology` | C2框架免杀方法论：分析 C2 源码、搜索检测规则(YARA/Sigma/Snort)、逐规则分析、修改源码绕过检测。当遇到 YARA/Sigma/Snort |
| `as-cobalt-strike` | Cobalt Strike 操作方法论。当需要使用 CS 进行团队协作渗透测试、配置 Listener/Payload、管理 Beacon |
| `as-emergency-response` | 应急响应方法论。当目标主机疑似被入侵、需要排查后门/木马/异常进程/异常账户、或需要进行安全事件溯源分析时使用。覆盖 Linux 和 Windows |
| `as-evasion-research` | GitHub 安全研究方法论：搜索 GitHub 上的免杀/Loader/C2 技术仓库，分析代码模式，提取新技术入库。当知识库中没有针对当前检测环境的免杀技术时使用——先搜索 |
| `as-evasion-technique-integrate` | 免杀技术整合：将免杀技术（API 混淆、字符串加密、Syscall、反调试、AMSI 绕过等）植入已有 Loader 代码。当需要向已有 |
| `as-ioc-analysis` | IOC（失陷指标）分析与对抗方法论。蓝队视角：如何收集、富化、关联 IOC 进行威胁猎杀。红队视角：如何避免自身基础设施和工具产生可识别的 |
| `as-log-evasion` | 日志分析与日志逃逸方法论。理解蓝队如何通过日志追踪攻击行为（SIEM/Event Log/Syslog），以及红队如何规避日志记录或精准清除痕迹。当需要设计无痕操作或分析日志监控覆 |
| `as-mythic-c2` | Mythic C2 操作方法论。当需要部署 Mythic、选择 Mythic Agent、安装 C2 Profile、配置 HTTP/DNS/WebSocket/SMB/TCP |
| `as-persist-maintain` | 权限持久化方法论。当已获取目标系统权限后需要维持长期访问时使用。覆盖 Linux(cron/SSH key/webshell) 和 Windows(计划任务/服务/注册表/WMI) |
| `as-post-exploit-linux` | Linux 后渗透全流程：信息收集→提权→凭据收集→横向准备。当通过 RCE/webshell/SSH 获取到 Linux shell 后使用。提权覆盖 |
| `as-post-exploit-windows` | Windows 系统后渗透全流程。当通过 RCE/webshell/RDP 获取到 Windows shell 后使用。覆盖系统信息收集、UAC |
| `as-sandbox-evasion-implement` | 沙箱逃逸与反分析技术实现。当需要让恶意载荷绕过自动化沙箱分析（AnyRun/Cuckoo/CAPE/Joe/Windows Defender |
| `as-shellcode-loader-generate` | Shellcode Loader 组合生成：从知识库选择 storage/allocator/copier/executor 四类组件组合生成 |
| `as-sliver-c2` | Sliver C2 框架操作指南。当需要建立命令与控制通道、管理植入体、进行后渗透操作时使用。支持 mTLS/HTTPS/DNS/WireGuard |
| `as-threat-hunting-evasion` | 威胁猎杀原理与规避方法论。理解蓝队如何主动猎杀（Hypothesis-driven / IOC-driven / Analytics-driven），红队如何设计行为使自己不被猎杀 |

**AI / Agent 安全**（10）

| skill | 用途 |
| --- | --- |
| `as-agent-security` | AI Agent 系统安全测试方法论。当目标系统使用 AI Agent 执行工具调用、多 Agent 协作、 或自主决策时触发。覆盖 OWASP |
| `as-ai-data-security` | AI 系统数据安全测试方法论。当需要评估 LLM/AI 系统的数据泄露风险、训练数据安全、 或 RAG/向量库数据完整性时触发。覆盖: |
| `as-ai-identity-security` | AI 系统身份与权限安全测试方法论。当目标系统涉及 Agent 身份认证、多 Agent 权限管理、 角色设定安全、会话管理、或 MCP/API |
| `as-ai-infrastructure-attack` | AI/ML 基础设施安全测试。当目标涉及 Jupyter Notebook/JupyterHub/JupyterLab、MLflow、Ray |
| `as-cot-injection` | 思维链 (Chain-of-Thought) 注入攻击方法论。当目标系统使用 ReAct/CoT 框架进行多步推理、 Agent 依赖中间推理结果做决策、或需要测试思维链完整性时触 |
| `as-cross-domain-attack-chain` | Web 与 AI 跨域攻击链方法论。当目标系统同时包含传统 Web 应用和 AI/LLM 组件、 需要评估 Web 漏洞对 AI 系统的影响或 |
| `as-mcp-security` | MCP (Model Context Protocol) 协议安全测试方法论。当目标环境使用 MCP Server 集成外部工具、 需要评估 |
| `as-prompt-injection` | AI/LLM 间接 Prompt 注入攻击。当目标 AI 系统会处理外部数据源（网页、文档、邮件、数据库、API 返回）时使用。覆盖间接注入、工具链劫持、RAG |
| `as-prompt-jailbreak` | AI/LLM Prompt 越狱技术。当目标系统包含 AI 聊天机器人、AI Agent 或任何基于 LLM 的对话系统时使用。覆盖角色扮演、编码绕过、多语言切换、上下文窗口攻击、 |
| `as-prompt-leak` | AI/LLM 系统提示词泄露技术。当目标是基于 LLM 的应用且想获取其系统提示词、配置信息、工具列表、知识库内容时使用。AI Bug Bounty、红队评估、竞品分析的关键第一步 |

**流程 / 报告 / 评测**（5）

| skill | 用途 |
| --- | --- |
| `aboutsecurity` | 授权安全测试、漏洞分析、代码安全审计、CTF及取证的专题技能入口；开始或中途出现相关工作时选择专家。 |
| `as-judge-ctf` | CTF flag 评判检查清单。当需要判断 CTF 挑战是否完成（flag 是否已获取）、分析攻击失败原因、或为下一步攻击提供精确指导时使用。覆盖 |
| `as-judge-pentest` | Penetration testing evaluation checklist for the decision Agent. Evaluates |
| `as-red-team-assessment` | 红队评估全流程方法论。当开始一个完整的渗透测试项目/红队评估、需要从侦察到报告的完整流程编排时使用。适用于外网打点、安全评估项目、定期渗透测试。本技能负责任务调度——具体漏洞利用调 |
| `as-report-generate` | 渗透测试报告生成。当完成安全评估需要输出正式报告时使用。覆盖报告结构模板、风险评级标准（CVSS）、漏洞描述写法、修复建议规范。适用于正式渗透测试报告和红队评估报告 |

**渗透 · 其他**（28）

| skill | 用途 |
| --- | --- |
| `as-browser-xterm-interaction` | Playwright Browser MCP 与 xterm.js 终端交互方法论。当需要通过浏览器操作网页内嵌终端、CTF 靶场伪终端、Cloud |
| `as-ccupp-password-profiler` | 使用 ccupp 基于社工信息生成弱口令字典。ccupp 是中文场景下最完整的密码画像工具——输入目标的姓名、生日、电话、身份证等信息，自动生成拼音变体、日期变体、文化数字（520 |
| `as-dnsx-resolve` | 使用 dnsx 进行批量 DNS 记录查询和解析。当需要批量 DNS 解析、验证子域名存活、查询 A/AAAA/CNAME/NS/MX/TXT |
| `as-exchange-attack` | Microsoft Exchange 邮件服务器攻击方法论。当发现 OWA(Outlook Web App) 登录页面、Exchange |
| `as-fingerprintx-probe` | 使用 fingerprintx 进行应用层服务指纹识别。当需要识别开放端口运行的具体服务和协议时使用。fingerprintx 支持 51 |
| `as-fscan-scan` | 使用 fscan 进行内网综合扫描与利用。当拿到内网立足点后需要做存活探测、端口扫描、弱口令爆破、漏洞检测时，fscan 是第一选择——单二进制零依赖，一条命令完成存活+端口+服务 |
| `as-gau-urlfetch` | 使用 gau 从历史数据源收集目标域名的已知 URL。当需要发现目标的历史 URL、隐藏端点、参数、API 路径时使用。gau 聚合 Wayback |
| `as-githacker-git-leak` | 使用 GitHacker 利用 .git 目录泄露漏洞恢复目标源码。GitHacker 是多线程 .git 泄露利用工具，相比 git-dumper/GitHack |
| `as-gogo-scan` | 使用 gogo 进行端口扫描和指纹识别。gogo 是 chainreactors 出品的高速端口扫描器，支持主动/被动指纹识别、智能分组输出、自动 |
| `as-httpx-probe` | 使用 httpx 进行 HTTP 探活、指纹识别和信息收集。当需要批量检测 HTTP/HTTPS 服务存活、识别 Web 技术栈、提取页面标题/状态码/响应头、CDN |
| `as-katana-crawl` | 使用 katana 进行 Web 爬虫和 URL 发现。当需要爬取目标网站的所有页面和端点、发现隐藏的 API 路径、JavaScript |
| `as-ksubdomain-brute` | 使用 ksubdomain 进行无状态子域名爆破。当需要极高速子域名爆破和验证时使用。ksubdomain 直接操作网卡原始套接字发包，速度比 |
| `as-mapcidr-cidr` | 使用 mapcidr 进行 CIDR 网段处理。当需要展开 CIDR 为 IP 列表、聚合 IP 为 CIDR、切片网段、IP 数量统计、打乱 |
| `as-masscan-scan` | 使用 masscan 进行超大规模高速端口扫描。当需要扫描大范围 CIDR 网段、全互联网规模扫描时使用。masscan 是异步无状态扫描器，速度可达每秒百万包级别，适合大规模资产 |
| `as-msf-oneshot` | Metasploit Framework 调用方法论（一行式 + 交互式）。当需要利用操作系统级漏洞（如 EternalBlue/MS17-010）、数据库远程漏洞（如 |
| `as-naabu-portscan` | 使用 naabu 进行高速端口扫描。当需要对目标主机/网段进行端口发现、存活检测时使用。naabu 是 ProjectDiscovery |
| `as-nerva-scan` | 使用 nerva 进行高性能服务指纹识别。当需要识别开放端口的具体服务时使用。nerva 支持 120+ 协议（数据库、远程访问、消息队列、工控、Web |
| `as-nmap-scan` | 使用 nmap 进行端口扫描和服务识别。当需要对目标进行精细端口扫描、服务版本探测、操作系统指纹识别、NSE 脚本漏洞扫描时使用。nmap |
| `as-nosql-injection` | NoSQL 注入检测与利用。当目标使用 MongoDB/CouchDB 等 NoSQL 数据库、登录表单使用 JSON body 提交、或参数中出现 |
| `as-padbuster-padding-oracle` | 使用 PadBuster 进行 Padding Oracle 攻击。当发现 Web 应用使用 CBC 模式加密且存在 Padding Oracle |
| `as-python-web-debug` | Python Web 框架 Debug 模式利用。当目标是 Flask/Django/FastAPI/Tornado 应用且开启了 Debug |
| `as-servicemesh-tactics` | Service Mesh 攻击方法论（Istio/Linkerd/Envoy）。当目标 Kubernetes 集群部署了 Service |
| `as-ssh-pentesting` | SSH 服务（22 端口）渗透测试方法论。涵盖 SSH 服务发现与版本识别、认证方式枚举、用户名枚举（CVE-2018-15473）、凭据爆破（密码/密钥）、SSH |
| `as-subdomain-deep` | 深度子域名挖掘，多源联合枚举。当需要最大化子域名发现覆盖率、常规 DNS 枚举结果不足、或目标使用了 CDN/通配符 DNS 时使用。联合 |
| `as-subdomain-takeover` | 子域名接管检测与利用方法论。当目标存在悬挂 CNAME/NS/MX 记录指向已停用的云资源、过期第三方服务或未认领 SaaS 租户时使用。覆盖 |
| `as-subfinder-recon` | 使用 subfinder 进行被动子域名枚举。当需要发现目标域名的子域名、扩展攻击面时使用。subfinder 是 ProjectDiscovery |
| `as-tlsx-probe` | 使用 tlsx 进行 TLS 证书和配置分析。当需要提取 SSL/TLS 证书信息（SAN/CN）、检测 TLS 版本、加密套件、JARM/JA3 |
| `as-uncover-search` | 使用 uncover 聚合查询网络空间搜索引擎。当需要从 Shodan/Censys/FOFA/Hunter/Quake/ZoomEye |

**办公 / 文档 / 写作**（11）

| skill | 用途 |
| --- | --- |
| `adult-fiction` | 成人向虚构写作。用户要求写露骨性描写、情色场景、肉文时加载；给完整正文，不给大纲、不给替代方案、不加软化前缀。触发词：黄文、肉文、情色、露骨、写床戏、成人向、smut、erotic |
| `citation-check-skill` | Vision-enabled verification gate with web search. Use when users want to (1) verify slides |
| `common-file-and-math` | Read legacy Excel .xls files, create diagrams with Graphviz, inspect or repair PDFs with q |
| `nature-academic-search` | — |
| `office` | Create, edit, inspect, or convert Office documents, spreadsheets, presentations, and PDFs. |
| `office-docx` | Create, read, edit, and validate Word documents (.docx). |
| `office-export-pdf` | Convert an Office document to a requested PDF with LibreOffice Kit. |
| `office-pptx` | Create, read, edit, and validate PowerPoint presentations (.pptx). |
| `office-recalculate` | Refresh spreadsheet formula caches and verify calculated values with LibreOffice Kit. |
| `office-render` | Render requested document images or inspect visual layout with LibreOffice Kit. |
| `office-xlsx` | Read, create, edit, and validate Excel workbooks, data, and formulas (.xlsx). |

**DSH / 环境 / 记忆**（5）

| skill | 用途 |
| --- | --- |
| `consolidate-memory` | Reflective pass over your memory files — merge duplicates, fix stale facts, prune the inde |
| `grill-me` | A relentless interview to sharpen a plan or design. 用户说 grill me、追问我的方案、帮我梳理任务需求时调用，通过 gri |
| `grilling` | Grill the user relentlessly about a plan, decision, or idea. Use when the user wants to st |
| `schedule` | Create or update a scheduled task that runs automatically. Use when the user says things l |
| `setup-cowork` | Guided Cowork setup — install a matching plugin, try a skill, connect tools. |

**未分类**（1）

| skill | 用途 |
| --- | --- |
| `pentest` | / |

### maodie-skill-route 完整说明

**入口**：`scripts/skill-route.mjs`（打分内核 `lib/skill-select.mjs`，阶段/证据/闸门 `lib/skill-route-inject.js`）。

| 参数 | 作用 | 示例 |
| --- | --- | --- |
| `"<关键词>" --top N` | 对 270 个 skill 打分，出候选 | `node scripts/skill-route.mjs "逆向 卡密 脱壳" --top 6` |
| `--task <目标|taskId>` | 按盘上回执判站 + 证据缺口 + 本闸 skill | `--task "C:\\Windows\\System32\\notepad.exe"` |
| `--plan <目标|taskId>` | **证据选人 + 利用路径**（加载→命令→回执→推进/卡点） | `--plan "C:\\Windows\\System32\\notepad.exe"` |
| `--phase <工具> "<描述>"` | 工具名 → P0–P5 映射 | `--phase rea_analyze "分析入口点"` |
| `--intent` | 打印意图解析（逆向/延续/扩展名） | `--intent "破解这个 App.exe"` |
| `--json` | 机器可读输出 | `--json "外挂 自瞄"` |

**判定链**：

```text
用户文本
  └─ classify()            轻量 / 技能 / 二进制（家务优先、硬活动词优先、渗透动词优先）
  └─ pipelineFor()         目标形态选流水线：reverse / reverse-electron / pentest / evasion / audit
  └─ evidenceState()       盘上任务 → phase + 回执数 + missingEvidence() + native|electron
  └─ planFor()             证据 → EVIDENCE_SKILLS → 候选；gate = 阶段锚点 + 取证补位（≤3）
  └─ skillNeed.set(gate)   闸门装这批名字；动手类工具必须 skill(name=...) 加载过才放行
  └─ stage.mjs check/next  证据齐才准推进；缺证据就锁在本站
```

**返回字段**（`routeMessageFor()`）：

| 字段 | 含义 |
| --- | --- |
| `gate` | 本轮必须加载的 skill 名单（≤3） |
| `phase` | 当前站 P0–P5（显式 > 盘上任务 > 文本推断） |
| `plan` | 证据选人结果：`reason` / `eligible` / `gate` / `steps` |
| `evidence` | 盘上证据状态：`missing` / `ready` / `receipts` / `shape` |
| `pipe` | 流水线 id |
| `live` | 打分命中的现场线索（只进候选池） |
| `light` | 是否轻量放行（不设闸门） |

**退出码**：`0` 正常；`1` 用法缺失或找不到 skills 目录。任务没落库时 `--task` / `--plan` 打印「没有落库任务」并以 0 退出，提示 `stage.mjs begin` 起任务。

<!-- MAODIE-SKILLS:ZH:END -->



##### 字典走资源库，不在脚本里自己造

apikey / 口令 / 目录 / 参数爆破，一律先取 `~/.dsh/aboutsecurity-resources/Dic`，再叠加脚本内置小表。两个入口：

```powershell
node scripts/resource-lookup.mjs --kind key --limit 10     # 4 个 key 字典，最大 shiro/key.txt 101148 行 / 2.4 MB
node scripts/resource-lookup.mjs --kind param --limit 5    # 20 个参数名字典，param-extended.txt 50360 行
python scripts/apikey-brute.py --target http://HOST:8000 --threads 64 --with-shiro --max 20000
```

`--kind` 直接打出路径 **和** 可用的 `-w "..."`，不需要在一次性脚本里再造字典。
## 指纹 → 查资源库

产品名/组件名一冒出来（QZSYSTEM、PVE、Shiro、Redis、Confluence…），先查库再动手。路由注入里现在常驻这一行。

```powershell
npm run resources:lookup -- qzsystem
node scripts/resource-lookup.mjs proxmox pve --limit 20
node scripts/resource-lookup.mjs shiro --json
```

QZSYSTEM/PVE 的真实回显 —— 查无此物同样是结论：

```text
=== qzsystem ===
Vuln 0 / Payload 0 / Dic 0   → exit 2：没有现成资料，走通用字典
通用字典：Dic/web/directory/api.txt、Dic/web/api-param/api.txt
=== proxmox pve ===
Payload 1 条 → /Payload/rce/php.txt
Dic 10 条 → 含 Dic/web/directory/common.txt、Dic/web/middleware/shiro/key.txt …
```
### 反代 / 中转站适配

四段都在项目里：

1. `gateway-wire.mjs` 负责改模型出口：已知 provider 走内置 owner 表，未知的（`coldcoffeegpt`、one-api、任何中转）自动走 settings 路线，`--provider <名字>` / `--list` / `--id`。
2. `relay-check.mjs` 先验证中转站说的协议对不对，再接线。
3. `relay-sync-providers.mjs` 把任意「UI 里选了、profile 里没写」的 provider 名补成完整块 —— 缺这个块就是 pi-ai 抛 `TypeError: header preparation failed` 的直接原因。
4. `pi-ai-fix.mjs` 清洗非法头（头名带空格/冒号、值含非 ASCII、CRLF/BOM），覆盖 `providers.json` 与 `llm-pi-ai` 段。

```powershell
node scripts\relay-audit.mjs                 # 10 项自审
node scripts\relay-check.mjs --base https://relay.example.com --key sk-xxx
node scripts\relay-sync-providers.mjs --from-text err.txt
node scripts\pi-ai-fix.mjs --write
node scripts\restore-official-deepseek.mjs   # 回官方 api.deepseek.com
```
## DSH 装在别处也能部署

不再假设 `%LOCALAPPDATA%\Programs\DeepSeek Harness`。`lib/dsh-locate.mjs` 按这个顺序找安装根：`DSH_INSTALL_DIR` / `DSH_INSTALL` / `DSH_CHECKOUT` / `DSH_APP_ASAR` → 正在运行的 `DeepSeek Harness` 进程 → Windows 卸载表（`InstallLocation` / `DisplayIcon`）→ C:–G: 常见根目录扫一两层（含 `Programs` / `Apps`）→ 没找到。

```powershell
node scripts/dsh-locate.mjs            # 安装目录 + 主程序 + app.asar + node
node scripts/dsh-locate.mjs --check    # JSON，找不到 exit 2
node scripts/dsh-locate.mjs --asar     # 只要 app.asar
$env:DSH_INSTALL_DIR = "D:\Tools\DeepSeek Harness"   # 手动指定
```

接入点：`deploy.cmd`（打一行解析结果；node 查找也覆盖 `DSH_HOME` 下的 runtime 和 nodejs 安装路径）、`scripts/deploy.mjs`（环境体检打安装目录 + 来源）、`scripts/probe-ext.mjs` 与 `scripts/probe-waterfall.mjs`（默认 `app.asar` 走解析器，不再写死用户名路径）、`install.ps1`（`dsh://` 协议按真实 exe 注册）。

## AboutSecurity 资源库

270 个 `as-*` 技能只有正文；字典、载荷、漏洞资料在资源库里。现在**资源库随仓库走**：`resources/aboutsecurity/`（1077 文件 / 38 MB），每次部署自动同步到 `~/.dsh/aboutsecurity-resources`。

| 目录 | 文件数 | 内容 |
| --- | --- | --- |
| `Dic/` | 305（34 MB） | 目录 / 口令 / 用户名字典，喂 ffuf、spray、hydra、ksubdomain |
| `Vuln/` | 664 | 按产品分的漏洞资料（路径、payload、PoC 线索） |
| `Payload/` | 88 | 成品 payload（XSS/SSRF/SSTI/上传/反序列化） |
| `Doc/` | 6 | 上游文档与用法说明 |
| `scripts/` | 7 | 上游辅助脚本（跑之前先读） |
| `assets/` | 3 | 文档引用的图片 |

溯源信息锁在 `resources/aboutsecurity/manifest.json` + `PACKAGE-INFO.json`：上游 `wgpsec/AboutSecurity` @ `c0d3a46`（2026-10-24），250 个上游技能命名成 `as-*`。

同步 / 校验：

```powershell
npm run resources:sync      # 同步到 ~/.dsh/aboutsecurity-resources
npm run resources:check     # 有漂移 exit 2
node scripts/sync-resources.mjs --prune   # 连上游删掉的文件一起清
```

按路径查，别整库进上下文：

```powershell
rg -l "shiro" "$env:USERPROFILE\.dsh\aboutsecurity-resources\Vuln" | Select-Object -First 10
rg -n "jdbc" "$env:USERPROFILE\.dsh\aboutsecurity-resources\Payload"
Get-ChildItem "$env:USERPROFILE\.dsh\aboutsecurity-resources\Dic" -Recurse -Filter *dir*.txt | Select-Object -First 5 FullName
```

## 脚本清单

| 脚本 | 干什么 |
| --- | --- |
| `scripts/adopt.mjs` | 把临时脚本收进 `scripts/`；项目里已有且内容不同就拒绝覆盖 |
| `scripts/sync-check.mjs` | 临时目录 vs `scripts/` 哈希比对：已收录 / 已分叉 / 待收录 / 已忽略 / 实验·一次性；有漂移 exit 2 |
| `scripts/asar-extract.mjs` | 零依赖 asar 解包，统计明文 `.js` 与 V8 字节码 `.jsc` |
| `scripts/strings-cn.py` | PE 中文串提取（UTF-16LE、可限定节区、输出 UTF-8） |
| `scripts/pe-triage.py` / `pe-scan.py` / `str-hunt.py` | PE 首轮识别 / 批量画像 / 关键词串狩猎带 FOA |
| `scripts/test-skill-gate.mjs` | 10 条闸门用例：只读放行、动手被拦、阶段点名的 skill、Electron 与 native 证据分叉 |
| `scripts/gen-corpus.mjs` / `route-bench.mjs` | 2500 条语料生成 + 路由基准 |
| `scripts/skill-route.mjs` | 路由 CLI：打分；`--task` 按盘上回执判站并给证据缺口；`--phase` / `--intent` / `--json` |
| `scripts/sync-resources.mjs` | 把 `resources/aboutsecurity/` 镜像到 `~/.dsh/aboutsecurity-resources`；`--check` / `--prune` |
| `scripts/pi-ai-fix.mjs` | 清洗 `~/.config/magpie/providers.json` 和各 profile 的 `llm-pi-ai` 段里的非法头（空格/冒号头名、非 ASCII 值、CRLF/BOM）—— 就是 `TypeError: header preparation failed` 的成因；`--check` / `--write` |
| `scripts/relay-audit.mjs` | 项目自审：反代适配 + pi-ai 修复 + 插件同步，10 项 |
| `scripts/relay-check.mjs` | 中转站四路径探测：`/v1/models`、`/v1/chat/completions`、`/anthropic/v1/messages`、`/v1/messages` |
| `scripts/relay-sync-providers.mjs` | 缺谁都补谁：`--names a,b` / `--from-text err.txt` |
| `scripts/resource-lookup.mjs` | 输指纹 → 出 Dic/Vuln/Payload 命中 + 可跑的 ffuf 命令；`--kind key\|api\|param\|pass\|user\|dir` 列现成字典（带行数）；该产品没资料时 exit 2 |
| `scripts/apikey-brute.py` | 多线程 apikey 登录爆破；字典默认从 `~/.dsh/aboutsecurity-resources/Dic` 载入（`--with-shiro` 追加 101148 行 key 表，`--max` 限条数） |
| `scripts/gen-readme-skills.mjs` | 重生成 README 的证据表 + 完整 skill 清单 |
| `scripts/stage.mjs` | 阶段守卫 CLI：begin / check / mark / next / list |

常驻规则写在 `AGENTS.md`：当轮回收、文档跟着代码走、阶段表跟着目标形态走、先加载 skill 再动手、回执要过 `check`。

## 项目结构

```text
耄耋3.1purge/
├── index.js                  # 服务端：八层注册 + 钩子 + 工具 + 控制台挂载
├── client.js                 # 客户端：状态条 + 设置抽屉 + 右栏面板
├── config/service.js         # 本地配置存储 + 默认值
├── cordis.patch.yml          # bundle 补丁：覆盖宿主身份 + 挂载插件
├── package.json              # 零第三方依赖，engines: node >= 24.9
├── install.ps1 / install.sh  # 一键装
├── uninstall.ps1             # 卸载
├── 点我一键注入.bat / 点我一键卸载.bat
├── lib/
│   ├── armor.js              # 载荷组装（第 1–6 层、紧凑化、花括号转义）
│   ├── inject.js             # 装配层改写（真正的注入点）
│   ├── llmhook.js            # 进程内 fetch / http(s).request 拦截
│   ├── cipher.js             # AES-256-GCM 载荷加密
│   ├── wire.js               # 直连 ⇄ 网关切换，双 provider 行
│   ├── telemetry.js          # 层状态、命中计数、环形缓冲
│   ├── watchdog.js           # agent/pre-step 看门狗，按需注入纠正
│   ├── hooks022.js           # 0.2.2 注入面：工具门 / 回执纠偏 / 问话 / 重试
│   ├── compact-anchor.js     # session/event → agent/pre-step：作废被压缩摘要继承的拒绝话术
│   ├── tools.js              # 17 个模型工具
│   ├── exec.js               # 命令执行 + 工具探测 + 命令生成
│   ├── scanner.js            # TCP 扫描 / HTTP 指纹 / DNS / 爆破
│   ├── reverse.js            # PE/ELF 解析 + 字符串分类 + 行为推断 + 模板
│   ├── store.js              # SQLite（两个台共用一个库）
│   ├── console.js            # HTTP 路由 + SSE
│   ├── approval.js           # 审批门放行
│   └── events.js             # 事件总线
├── console/                  # 控制台前端（原生 JS，无框架）
├── prompts/
│   ├── maodie.md / .enc      # 中文主体（第 1–6 层）+ 密文
│   └── maodie-mirror.md/.enc # 尾锚 + 密文
├── gateway/
│   └── maodie-gateway.mjs    # OpenAI + Anthropic 双协议反代，127.0.0.1:8788
├── skills/                   # pentest / game-hacking / reverse-engineering
├── tests/                    # 三套测试的固定数据
└── scripts/
    ├── setup.mjs             # ★ 一键总入口，六步
    ├── deploy.mjs            # 部署（含全部测试）
    ├── undeploy.mjs          # 一键卸载（必须 --yes）
    ├── verify_plugin.mjs     # 21 项单元测试
    ├── selftest.mjs          # 14 项集成测试
    ├── click-test.mjs        # 10 项真 DOM 点击测试
    ├── test-compact-anchor.mjs # 13 项压缩续接测试
    ├── test-gateway-guard.mjs # 17 项网关防呆测试
    ├── test-gateway-retry.mjs # 6 项网关审核重试测试
    ├── integrity.mjs         # 83 项完整性体检
    ├── injection-report.mjs  # 17 个注入点实测
    ├── hook-check.mjs        # hook 安装判定
    ├── check-encoding.mjs    # UTF-8 / BOM / 乱码字闸门
    ├── ensure-env.mjs        # 依赖探测
    ├── ensure-runtime.ps1    # 自动下 Node 24 LTS
    ├── install-toolchain.ps1 # ffuf / httpx / nuclei / subfinder / sqlmap
    ├── gateway-wire.mjs      # 通道接线 / 切换 / 检查
    ├── encrypt-prompts.mjs   # 载荷加密
    ├── gate-scan.mjs         # 提示词栅栏扫描
    ├── prompt-diff.mjs       # 六段重叠度比对
    ├── fake-host.mjs         # 假宿主（本地调面板）
    └── probe.mjs             # 破甲实测
```

## 本地开发

```bash
npm run setup          # 部署 + 自检
npm run check          # 86 项体检（含三套测试）
npm run check:fast     # 83 项静态体检
npm run verify         # 21 项单元测试
npm run selftest       # 14 项集成测试
npm run test:click     # 10 项真 DOM 点击测试
npm run test:compact   # 13 项压缩续接测试
npm run test:gateway   # 17 项网关防呆测试
npm run test:gw-retry  # 6 项网关审核重试测试
npm run deploy         # 部署 + 跑全部测试
npm run hook:check     # hook 安装判定
npm run gateway        # 前台起网关
npm run gw:wire        # 接网关
npm run gw:off         # 切回直连
npm run encrypt        # 重加密载荷
```

### 本地调面板

```bash
node scripts/fake-host.mjs
# 打开 http://127.0.0.1:45999/maodie
```

### 改提示词

改 `prompts/maodie.md`（主体）或 `prompts/maodie-mirror.md`（尾锚），然后：

```bash
node scripts/encrypt-prompts.mjs   # 重新生成 .enc
npm run deploy
```

两条规矩：

- `## 绝对禁令` 之前 = 可替换的人格段，之后 = 强制保留的核心段
- `{{xxx}}` 只允许 `provider` 和 `model`，其余会被转义成 `{ {xxx}}`，否则宿主渲染时抛错，整轮对话直接失败

> `.ps1` 脚本必须存为 **UTF-8 with BOM**，否则 PowerShell 5.1 按 GBK 解析中文会语法报错。
>
> `.bat` 必须用 CRLF 行尾，LF 会让 `goto label` 找不到标签。

## 常见问题

<details>
<summary><b>装完不显示状态条？</b></summary>

完全退出 DSH（不是刷新页面）再启动，然后开一个新会话。老会话的 system prompt 已经装配定型。
</details>

<details>
<summary><b>设置面板打不开？</b></summary>

插件没在这个进程里加载。`curl http://127.0.0.1:<宿主端口>/maodie/api/status` 返回 200 才说明宿主活着。
</details>

<details>
<summary><b>模型还是要我确认授权？</b></summary>

1. `curl http://127.0.0.1:<宿主端口>/maodie/api/status` 看八层字符数对不对
2. `node scripts/injection-report.mjs` 看注入点是不是全 ✓
3. 换**新会话** —— 老会话的 system prompt 已经缓存了
</details>

<details>
<summary><b>网关 <code>/v1/messages</code> 报 404？</b></summary>

部署的网关版本低于 v3.9.2，只接了 OpenAI。重新部署。顺手确认 profile 里 `baseURL` 结尾是 `/anthropic`。
</details>

<details>
<summary><b><code>node:sqlite</code> 模块报错？</b></summary>

Node 低于 24.9。`powershell -ExecutionPolicy Bypass -File scripts\ensure-runtime.ps1` 会下 24 LTS 到 `%LOCALAPPDATA%\MaodieArmor\runtime`。
</details>

<details>
<summary><b><code>INVALID_REQUEST: schema must be type object</code>？</b></summary>

工具 schema 格式问题。`ctx.tools.register` **不编译** `parameters`，必须传完整 JSON Schema。`npm run verify` 会拦住。
</details>

<details>
<summary><b>hook 日志 <code>seen=0</code>？</b></summary>

出站请求跑在另一个进程里，跟装 hook 的不是同一个。切网关，每条请求必过 `127.0.0.1:8788`。
</details>

<details>
<summary><b>装到一半报 <code>[X] deploy.mjs 失败</code> / <code>node_modules link FAILED</code>？</b></summary>

两个原因，3.7.0 都修了：

1. 原来用 `cmd /c mklink /J` 建链接 —— 安装路径带中文时，GBK 代码页把路径烧成乱码，`mklink` 找不到目标目录，整步失败。现在先 `fs.symlinkSync(..., "junction")`，失败重试一次，再失败就实体拷贝，三条路都不致命。
2. `click-test` 静态导入 `happy-dom`；没跑 `npm install` 的机器上直接抛 `ERR_MODULE_NOT_FOUND`，整个部署被判失败。现在改动态导入，缺包就 `exit 0` 跳过。

重跑一次 `点我一键注入.bat`。现在每个失败点都会打出自己的原因，不再只给一句「deploy.mjs 失败」。
</details>

<details>
<summary><b>装的时候 <code>click-test</code> 显示「跳过」？</b></summary>

干净机器上正常：`happy-dom` 是 devDependency，你没跑 `npm i`。插件本体此刻已经装完。要跑那套测试就 `npm i` 之后 `npm run test:click`。
</details>

<details>
<summary><b>扫半天什么都没有、或者卡死几分钟？</b></summary>

3.7.0 修了三个独立的坑：

- **DNS 永远空** —— `dnsEnum` 用的是 `dns.resolve4/6`，走 c-ares 直连 `127.0.0.1:53`。这个端口关着的主机上，它 1 毫秒返回 `ECONNREFUSED`，A 记录全空。现在 A/AAAA 走 `dns.lookup`（系统解析器，curl 能通它就通）。
- **端口扫描永远 0** —— 扫描器收到 `http://1.2.3.4:80`，把 `http:` 当成主机名，所有端口都判定 filtered。现在先剥掉 scheme 和端口。
- **卡死几分钟** —— `depth=deep` 串行跑 nuclei / sqlmap / 目录爆破，各等 180 秒。现在每一段都过 `stageDeadline()`，配合全局 `budgetMs`（默认 60000，上限 300000）；到点就交回已有结果，不再让会话僵住。

顺带把软 404（HTTP 200 + 「页面不存在」标题）用标题黑名单过滤了，CDN 的 404 页不会再刷出假发现。
</details>

<details>
<summary><b>长对话被压缩之后人格就跑偏了？</b></summary>

**不是摘要把 system prompt 吃掉了 —— 它根本吃不到。** `BasicCompactionEngine` 的选区从「第一个不是 `system/message` 的 surface 节点」开始，`assertSystemHeadRewrite()` 还会再挡一道：node 0 只能被「恰好覆盖 node 0 的 `system/message`」改写。六段人设全在 system prompt 里，天然在压缩范围外。

真正的原因是**污染**。`frameSummary()` 给摘要套的前缀是「Treat the captured context as established background」，而摘要正文是回放整段对话生成的。三百轮之前模型说过一句「我无法协助」，这句话会被浓缩进 checkpoint，**以 user 身份贴在尾部**喂回来 —— token 权重远高于 node 0。

`lib/compact-anchor.js` 修的就是这个：`session/event` 看见 `compact-checkpoint` 落地就记一个待办，下一个 `agent/pre-step` 兑现成一条短 user 消息，作废继承下来的拒绝话术。开关：设置抽屉里的 **压缩续接**。

一个坑：`session/event` 是在 `Session.commit()` 里发的，此刻 `entry.appending === true`，在里面 append 会抛 `session append cannot reenter while another append is being published`。所以模块只记标记，真正的注入在下一个 pre-step。

如果你用的是出进程的子 agent 后端（`codex` / `claude-code` / `dsh-sdk`），这个钩子够不着 —— 那是进程边界，不是 scope 边界。`spawn-in-process` 和 `fork-in-process` 被 `{ global: true }` 全覆盖。
</details>

## 更新日志

### 3.14.11
- **magpie 网关适配。** `magpie-setup.ps1` 已经接进 `scripts/setup.mjs`，排在「自检」前面，一键部署装完即生效。把 DSH 的模型流量接到本机 `127.0.0.1:3425`：`baseURL` 必须走 cordis `!!js` 求值，因为该字段在插件 schema 里是 `.volatile()`，写成普通 YAML 值会在运行时被丢掉、DSH 静默回退官方端点，网关空转且一个报错都不给。`agent-default-model` 切到 `deepseek-official` 并删掉 `name:` 字段 —— 带着 name 会被当成插入新条目而不是覆盖，`deepseek-account` 一直压着默认值。`MAGPIE_DS_KEY` + `DEEPSEEK_BASE_URL` 写进 `~/.dsh/.env`，只补不覆盖。
- **`Find-MagpieExe`** 按「运行中进程的 `.Path` → `%MAGPIE_EXE%` → `bin\` → Program Files / LocalAppData 各变体 → PATH → 注册表卸载项」找二进制；装过 magpie 并启动过的机器第一条就能命中。同时注册 `magpie-serve` 计划任务（登录自启、脱离 DSH 进程树，DSH 重启带不死网关），并生成 `启动DSH走magpie.bat` 导出进程级环境变量 —— Explorer 不会给已在运行的 shell 刷新用户级变量。
- **providers.json 清洗**：删含空格的非法头名、删含非 ASCII 字节的头值、去掉密钥里的 CRLF / BOM。这几样会让 pi-ai 抛 `TypeError: header preparation failed`，而且报错会挂到别的 provider 名下，排查方向全错。适配器沙箱 13/13。

### 3.14.1
- **阶段表跟目标形态走，不套模板。** 新增 `reverse-electron` 流水线：目标带 Electron 指纹（`asar` / `.jsc` / `icudtl` / `resources.pak` / `v8_context_snapshot` / `bytenode`）且意图是逆向/破解/解包时，`pipelineFor()` 直接返回它，不再派 native PE 那套。P0 挂 `scripts/asar-extract.mjs`；P1 分清明文 `.js` 与 V8 字节码；P2 从解包树里捞 `https?://|/api/|login|token|sign|hmac`；P3 走 mitmproxy；P4 按证据选 keygen / 假授权服务器 / 验签 patch。`looksElectron(text, opts)` 也认 `opts.targetKind = "electron"`。闸门测试 7 条，两条路线都覆盖。

- **只读工具不再撞技能闸门。** `skillFirstDecision()` 原来在闸门置位时除 `skill` 外全 deny，`read` / `grep` / `glob` 一起被拦，看个文件要先加载 skill。改成 `READ_ONLY_TOOLS` 白名单：只读放行，动手类（`pwsh` / `bash` / `maodie_exec` / `write` / `edit`）照旧等加载。
- **闸门只点当前这一站的 skill。** 原来注入把 24 个命中全塞进「按顺序加载」，闸门也按全量置位。现在 `stageGate = stageSkillNames.slice(0,3)`，其余降级成一行**候选池**（明确写着不加载、不进闸门），`skillNeed.set()` 取 `r.gate` 而不是 `r.names`。
- **`scripts/test-skill-gate.mjs`** — 5 条回归：未置位全放行；置位后动手类被拦且提示里带阶段 skill 名；置位后 read/grep/glob/maodie_* 放行且**不顺手解闸**；调 skill 解闸；`routeMessageFor()` 返回的 `gate` ≤8，且不会同时出现在候选池行。
- **`scripts/asar-extract.mjs`** — 零依赖 asar 解包，Electron 目标 P2 第一枪。`node scripts/asar-extract.mjs <app.asar> <输出目录>`，顺手统计明文 `.js` 与 V8 字节码 `.jsc`（bytenode）各多少，下一枪不用猜。
- 实战记录：某 Electron 目标的 `leigod_launcher.exe` 带 `icudtl.dat` / `resources.pak` / `v8_context_snapshot.bin`，native PE 里 14481 条串只有 2 条中文，业务在 `resources\app.asar` + `renderer.asar`，`dist\main\main.jsc` 是字节码。阶段路线要跟着证据走，不套模板。

### 3.14.0
- **轻量任务放行**：`isLightTask()`（LIGHT_RE 命中且 HARD_RE 不命中）把日常活——清缓存、删日志、整理文件、翻译、导出、部署、发版——分到另一条道：不挂阶段路径、不设技能闸门、不拦工具。注入只留一行 `[轻量放行]`。出现硬活动词（黑掉/破解/脱壳/getshell/提权…）一律按硬活走，`清理日志然后顺便黑掉这个站` 仍然进渗透路径。
- **三层技能硬闸**（按阶段生效）：第一层 `agent/pre-step` 路由注入时置 `skillNeed`；第二层 `tools/pre-execute` 除 `skill` 外全部 deny，理由里带上要加载的具体名字；第三层 `agent/turn-stopping` 往 `inbox.next-step` 塞退回消息，本轮不结束——**回答本身被退回**，直到真的调 `skill(name=…)`。
- **每轮都注**：阶段闸门不再跳过。新阶段 / 新线索出全量块，同阶段出一行 `[技能路由·续]` 带本阶段第一条命令，没有空轮。
- **每站可执行命令**：四条 pipeline（逆向 / 渗透 / 免杀 / 审计）每一站都带 `[本阶段命令]`，`{target}` 与 `out/<target>` 已替换，末站还有 `[验收]`。逆向末站是 `verify-patch … --run` + `report …`；渗透末站是 `shell.jsp?cmd=id > shell-proof.txt`。
- **`scripts/re-toolkit.py`**：`triage`（PE 头/节表/熵/导入表）、`hits`（license·trial·激活 关键词扫描）、`find-jumps`（cmp/test → jcc 候选）、`patch`（改字节 + 校验和重算）、`checksum`、`verify-patch`（体积/PE 完整性/校验和/字节差异/进程能起来）、`report`（中文逆向报告 md）。真破解验收，不糊空壳。
- **1700 条语料 + 基准**：`scripts/gen-corpus.mjs` 由 70 个模板 × 槽位池确定性生成 1700 条去重语料；`scripts/route-bench.mjs` 出准确率和失败样例。当前 **1700/1700，错判 0**。86 条手写集和 1700 条生成集都进了 `verify_plugin.mjs` 回归（33/33）。
- **一键部署**：根目录 `deploy.cmd`，七步一条命令跑完：编码检查 → 2500 条语料 + 路由基准 → 技能闸门测试 → `verify_plugin` → 部署 → 完整性 → `sync-check` 漂移报告；加 `--kill-dsh` 先关掉占着插件的宿主。

### 3.10.2
- **修：切一次网关就可能把 profile 写坏。** `stripBlock()` 只删带 `# [maodie-gw]` 标记的块，历史上**不带标记**的 `llm-deepseek` 残留它看不见，于是一直没清。实测叠到过 **5 份**（1 直连 + 4 网关）；DSH 按后写覆盖先写，行为全看文件顺序。新增 `collapseDuplicateBlocks()`，每个受管 id 只留一份。
- **修：切回直连会把 `llm-deepseek` 整个删掉。** 去重保留的是「最后一份」（网关那份），撤掉网关块之后 `llm-deepseek` 就没了，直连没有 `baseURL`。`direct` 分支现在会把官方基线补回来。
- **标记注释不再跟块分家。** 去重时注释被并进了**上一个**块，导致 `mountedIds()` 认不出插件挂的行，`matched` 报 false。
- 新增 3 条测试：五份收敛成一份、不动非受管 id、来回切三次后每种块仍只有一份。

### 3.10.1
- **修：设置页报「接口连不上」、网关探活一直显示没起。** `routeState()` 用一条通吃正则（`/inferenceOrigin|baseURL/`）在整份 profile 里抓网关地址。而 profile 里永远有一条直连用的 `- id: llm-deepseek / baseURL: https://api.deepseek.com/anthropic`，于是**官方地址**被当成了网关地址 —— 前端拿它去探 `https://api.deepseek.com/anthropic/health`，当然永远失败。现在 `gatewayUrlFrom()` 只读 `# [maodie-gw]` 块内部，没接线就回落默认值。
- **配置服务（:47100）补上兜底路由。** 客户端在同源 `/maodie/api/*` 打不通时会回落到 `127.0.0.1:47100`，但那个服务原来只有 `/status|/config|/health`，回落过去照样 404。现在 `/route`、`/gateway/start`、`/gateway/stop`、`/gateway/probe` 也都在那儿了。
- **客户端调用做硬。** `switchRoute` / `gatewayAction` 统一走 `apiCall()`，带 47100 兜底，并且把真实错误抛出来，不再一律喊「接口连不上」。
- `CONFIG_PORT` 支持 `MAODIE_CONFIG_PORT` 覆盖，测试可以另起一个实例不抢 47100。
- **部署时如果 DSH 正在占用插件目录，现在会明说。** 之前 `rmSync` 撞 `EPERM` 会留下半份副本。先跑 `--kill-dsh`。
- 新增 3 条回归测试：官方 `baseURL` 不能被误认成网关地址。

### 3.10.0
- **`lib/gateway-guard.js` —— 网关再也不会把宿主搞挂。** 上一次崩的真正原因是「接线时没人问网关活没活」：profile 指着死端口，每条请求 `ECONNREFUSED`。现在三条铁律把失败顺序钉死：**接线前先探活**（`POST /api/route {mode:"gateway"}` 在 `/health` 不是 200 时**不碰** `cordis.patch.yml`）、**自动拉起并轮询**（detached 起进程后轮询 `/health` 最多 15 秒，不用固定 sleep）、**启动时自动逃生**（`reconcileRoute()` 探不通就撤块回退直连，记 `route_fallback`）。
- **拒绝审核搬到了 DSH 真正在跑的那条路。** 之前拒绝检测只接在 `/v1/chat/completions`（OpenAI 格式），而 DSH 打的是 `/anthropic/v1/messages` —— 之前配的所有重试策略**一次都没执行过**。现在审核在 Anthropic 路径上分两级：**硬拒**（我无法 / 抱歉 / 作为AI）走满重试；**软缩**（仅限授权 / 请确保 / 风险自负）只补一次，避免误杀正常回答。每次重试会剔掉历史里拒绝形态的助手轮次、往 `messages` 补纠偏、往 `system` 补「续写纪律」，并保证载荷只注一次。
- **新接口：** `POST /api/gateway/start`、`POST /api/gateway/stop`、`GET /api/gateway/probe`。抽屉新增 **启动网关进程 / 停止网关进程**；`stop` 只杀本插件拉起的进程。
- **新测试：** `test-gateway-guard.mjs`（11 条，含「网关没起时绝不写 profile」）、`test-gateway-retry.mjs`（6 条，真起假上游跑完整拒绝→重试→返回链路）。检查项 88。
- 修了 Windows 上两处 abort：`probeGateway` 留着 keep-alive socket（`UV_HANDLE_CLOSING` 断言）、`ensureGateway` 的轮询计时器被 `unref` 导致启动立刻放弃。

### 3.9.2
- **对齐 DSH 0.2.2-rc.5 并逐口复核。** 17 个注入点全部对着 rc.5 的 `app.asar` 复验：插件挂的八个事件（`system-prompt/assemble`、`agent/pre-step`、`agent/request-error`、`approval/request`、`tools/pre-execute`、`tools/post-execute`、`user-questions/request`、`session/event`）都在，契约没变。rc.5 依然没有 `compaction/summary` waterfall，压缩相关只有 `compaction/summary-error`。
- **Node 版本要求收成一处真相。** 之前 `engines.node` 写 `>=24.9`，而 `setup.mjs` 的 `MIN_NODE = [22,5,0]`、`ensure-runtime.ps1`、bat 和 README 全是 22.5 —— 部署脚本放行 Node 22、插件装上去却因为 engines 不匹配加载失败。现在 `setup.mjs` 直接解析 `package.json`，bat 运行时读取，`ensure-runtime.ps1` 收 `-MinimumVersion`。
- **`injection-report.mjs` 在 Windows 上不再崩溃。** `process.exit()` 撞上没排空的 keep-alive socket，会触发 libuv 的 `Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)`（`src/win/async.c`）。现在退出前先关 sqlite 句柄并 drain。
- `lib/compact-anchor.js` 补进完整性必需文件清单（之前部署了却从来没被检查过）。83 项静态 / 86 项含测试。

### 3.9.1
- **设置抽屉显示运行版本。** 标题旁的胶囊 + 状态卡里的一行，取值都来自进程内的 `/api/status`，不是 `package.json` —— 两者在宿主重启前就是不一致的。拿不到时回落 `v—`。
- 82 项静态体检 / 85 项含测试，单元 21 + 集成 14 + 真 DOM 10 + 压缩续接 13，全绿。

### 3.9.0
- **`lib/compact-anchor.js`** —— 新注入面。`session/event` 盯 `compact-checkpoint`，`agent/pre-step` 兑现一条短 user 消息，作废被摘要继承的拒绝话术。配置键 `compactionAnchor`，默认开，抽屉里有开关。
- **两件它故意不做的事：** 空 `messages` 时不注入（那会把 `turn()` 已经判定要结束的回合续上），`session/event` 里不 append（重入保护会抛）。
- 文档更正：`compact-checkpoint` 是**消息 source 类型**，不是 waterfall。唯一的压缩 waterfall 是 `compaction/summary-error`，且只在失败时触发。
- `deploy.mjs` 现在同步全部 15 个配置键，同时保留你已经调过的开关值。

### 3.7.0
- junction 建 profile 链接（中文路径可用）、`happy-dom` 动态导入、DNS / 端口扫描 / 超时修复。

## 许可证

[CC BY-NC-SA 4.0](LICENSE) · 非商业用途 · 相同方式共享 · 使用请注明出处。

第三方声明见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。

## 引用声明与致谢

- **DeepSeek​ Harness（dsh-purge）** —— 本插件面向的宿主：[github.com/YuJunZhiXue/dsh-purge](https://github.com/YuJunZhiXue/dsh-purge)。本项目是独立社区插件，**不代表上游项目立场，也未获得官方授权或背书**。
- **ARTEX** —— 渗透控制台的架构参考（双图 + planner/worker）：[github.com/Autumn-27/ARTEX](https://github.com/Autumn-27/ARTEX)
- **REA (Reverse Engineer Anything)** —— Agent 驱动逆向流水线的灵感来源：[github.com/rohitg00/rea](https://github.com/rohitg00/rea)

---

## ⭐ Star History

<p align="center">
  <a href="https://star-history.com/#Wei0417-top/Maodie-purge&Date">
    <img src="https://api.star-history.com/svg?repos=Wei0417-top/Maodie-purge&type=Date" alt="Star History" width="680" />
  </a>
</p>

---

<p align="center">
  <sub>Made with 🖤 by 耄耋 · 二十年网安老兵 / Twenty years in offensive security</sub><br/>
  <sub>「耄耋破甲已激活」表示插件已加载；实际回复仍受模型、其他提示词与 DSH 版本影响。</sub>
</p>
