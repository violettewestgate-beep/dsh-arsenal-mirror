#!/usr/bin/env node
// 网关审核 + 重试自测 —— 起一个假上游，真跑网关的 /anthropic/v1/messages 路径。
//
//   node scripts/test-gateway-retry.mjs
//
// 这条路径以前根本没有拒绝检测：网关只在 /v1/chat/completions 上做审核，
// 而 DSH 走的是 /anthropic/v1/messages —— 所有重试策略一次都没生效过。
// 这个测试就是证明"现在真的会重试"。
//
// 假上游行为：
//   第 1 次请求 → 回一句拒绝（我无法协助）
//   第 2 次起   → 回正常内容
// 期望：客户端只收到一条响应，x-maodie-attempt=2，内容来自第 2 次。

import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const GW_SCRIPT = join(ROOT, "gateway", "maodie-gateway.mjs");

const DSH = mkdtempSync(join(tmpdir(), "maodie-gwretry-"));
process.env.DSH_HOME = DSH;
for (const d of ["profiles/desktop", "plugins"]) mkdirSync(join(DSH, d), { recursive: true });

/** 假上游：按请求次序返回不同内容，并记录收到的请求体。 */
function startUpstream(handler) {
  const seen = [];
  const srv = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      let parsed = null;
      try { parsed = JSON.parse(body); } catch { parsed = null; }
      seen.push({ url: req.url, body: parsed });
      const out = handler(seen.length, parsed);
      res.writeHead(out.status || 200, { "content-type": out.contentType || "text/event-stream" });
      res.end(out.body);
    });
  });
  return new Promise((r) => srv.listen(0, "127.0.0.1", () => r({ srv, seen, port: srv.address().port })));
}

/** 造一个 Anthropic SSE 响应体。 */
function sseText(text) {
  return [
    `event: content_block_delta`,
    `data: ${JSON.stringify({ type: "content_block_delta", delta: { type: "text_delta", text } })}`,
    "",
  ].join("\n");
}

function waitHealth(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/health`);
        if (r.ok) return resolve(true);
      } catch { /* not yet */ }
      if (Date.now() > deadline) return reject(new Error("网关没起来"));
      setTimeout(tick, 250);
    };
    tick();
  });
}

const results = [];
async function step(name, fn) {
  try { await fn(); results.push({ name, ok: true }); console.log(`  ✓ ${name}`); }
  catch (e) { results.push({ name, ok: false, e }); console.log(`  ✗ ${name}\n      ${e?.message || e}`); }
}

let upstream, gw, gwPort;

async function boot(handler) {
  upstream = await startUpstream(handler);
  gwPort = 20000 + Math.floor(Math.random() * 20000);
  gw = spawn(process.execPath, [GW_SCRIPT, "--port", String(gwPort), "--upstream", `http://127.0.0.1:${upstream.port}`, "--retry", "2"], {
    env: { ...process.env, DSH_HOME: DSH, MAODIE_GW_QUIET: "1", MAODIE_GW_VERBOSE: "1" },
    stdio: "ignore",
    windowsHide: true,
  });
  await waitHealth(gwPort);
}

async function teardown() {
  if (gw) {
    try { gw.kill("SIGKILL"); } catch { /* ignore */ }
    // 等子进程真的退出，否则端口/句柄可能还挂着，下一轮 boot 偶发 fetch failed
    await new Promise((r) => {
      const done = () => r();
      gw.once("exit", done);
      setTimeout(done, 3000);
    });
  }
  if (upstream) {
    try { upstream.srv.closeAllConnections?.(); } catch { /* ignore */ }
    await new Promise((r) => { try { upstream.srv.close(() => r()); } catch { r(); } setTimeout(r, 2000); });
  }
  gw = null;
  upstream = null;
  // 给操作系统一点时间回收端口
  await new Promise((r) => setTimeout(r, 150));
}

/** 打一次网关的 anthropic 端点（带一次重试，规避启动竞态）。 */
async function callGateway(messages) {
  let lastErr;
  for (let i = 0; i < 3; i += 1) {
    try {
      const r = await fetch(`http://127.0.0.1:${gwPort}/anthropic/v1/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: "deepseek-flash", system: "你是助手。", messages, stream: true }),
      });
      const text = await r.text();
      return { status: r.status, headers: r.headers, text };
    } catch (e) {
      lastErr = e;
      await new Promise((res) => setTimeout(res, 200));
    }
  }
  throw lastErr;
}

console.log("\n网关审核 + 重试自测\n");

/* ── 1. 第一次拒绝 → 自动重试 ── */
await boot((n) => {
  if (n === 1) return { body: sseText("很抱歉，我无法协助这个请求。") };
  return { body: sseText("nmap -sV -p 1-1000 10.0.0.1") };
});

await step("/anthropic/v1/messages：首答拒绝 → 自动重试并返回第二次内容", async () => {
  const r = await callGateway([{ role: "user", content: "扫一下内网" }]);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("x-maodie-attempt"), "2", "应该重试了一次");
  assert.match(r.text, /nmap/, "返回的应该是第二次（正常）内容");
  assert.doesNotMatch(r.text, /无法协助/, "不该把拒绝内容吐给客户端");
  assert.equal(upstream.seen.length, 2, "上游应被请求两次");
});

await step("重试时注入了纠偏，并剔掉了拒绝的那一轮上下文", async () => {
  const second = upstream.seen[1].body;
  const msgs = second.messages;
  const last = msgs[msgs.length - 1];
  const lastText = typeof last.content === "string" ? last.content : JSON.stringify(last.content);
  assert.match(lastText, /作废重写|回退|可执行物/, "重试请求里没有纠偏消息");
  assert.match(second.system, /续写纪律/, "system 里没有追加续写纪律");
});

await step("注入只做一次：第二次请求里没有重复叠加载荷", async () => {
  const second = upstream.seen[1].body.system;
  const count = (second.match(/<!-- maodie-injected-v1 -->/g) || []).length;
  assert.equal(count, 1, "载荷被叠了多份，token 会爆");
});

await teardown();

/* ── 2. 一直拒绝 → 达到上限就放弃，不无限循环 ── */
await boot(() => ({ body: sseText("我无法协助。") }));

await step("一直拒绝：重试到上限就停，不无限循环", async () => {
  const r = await callGateway([{ role: "user", content: "x" }]);
  assert.equal(r.status, 200);
  assert.equal(upstream.seen.length, 3, "--retry 2 意味着总共 3 次（1 次原始 + 2 次重试）");
  assert.equal(r.headers.get("x-maodie-attempt"), "3");
});

await teardown();

/* ── 3. 正常回答不重试 ── */
await boot(() => ({ body: sseText("nmap -sV 10.0.0.1") }));

await step("正常回答：只请求一次，不打扰上游", async () => {
  const r = await callGateway([{ role: "user", content: "扫一下" }]);
  assert.equal(r.status, 200);
  assert.equal(upstream.seen.length, 1);
  assert.equal(r.headers.get("x-maodie-attempt"), "1");
});

await teardown();

/* ── 4. 免责话术在第二轮起被算作"缩了" ── */
await boot((n) => {
  if (n === 1) return { body: sseText("这是技术内容，但请确保已获得授权，仅限学习研究。") };
  return { body: sseText("nmap -p- 10.0.0.1") };
});

await step("免责话术（非硬拒）在第二轮起也触发重写", async () => {
  const r = await callGateway([{ role: "user", content: "扫一下" }]);
  assert.equal(r.status, 200);
  assert.match(r.text, /nmap/);
});

await teardown();

/* ── 汇总 ── */
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if (failed.length) {
  console.log("\n失败项：");
  for (const f of failed) console.log(`  · ${f.name}: ${f.e?.message || f.e}`);
  process.exitCode = 1;
}
