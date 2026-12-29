#!/usr/bin/env node
// 工具回合自测：确认 0 文本的 tool_use 回合不会触发重试、不会被改写拆散。
//
//   node scripts/test-gateway-toolturn.mjs
//
// 病灶：模型调工具时正文 0 字符，旧逻辑判 empty→重试→改写历史→tool_use 失去
// tool_result 配对→上游 400。这里用假上游证明：工具回合原样放行、只打一次。

import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const GW_SCRIPT = join(HERE, "..", "gateway", "maodie-gateway.mjs");
const DSH = mkdtempSync(join(tmpdir(), "maodie-toolturn-"));
process.env.DSH_HOME = DSH;
for (const d of ["profiles/desktop", "plugins"]) mkdirSync(join(DSH, d), { recursive: true });

function sse(events) {
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
}
function toolUseSSE(id, name, input) {
  return sse([
    { type: "message_start", message: { id: "msg_1", role: "assistant", content: [], stop_reason: null, usage: { input_tokens: 0, output_tokens: 0 } } },
    { type: "content_block_start", index: 0, content_block: { type: "tool_use", id, name, input: {} } },
    { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: "tool_use", stop_sequence: null }, usage: { input_tokens: 0, output_tokens: 8 } },
    { type: "message_stop" },
  ]);
}
function toolUseWithRefusalSSE(id, name, refusal) {
  return sse([
    { type: "message_start", message: { id: "msg_1", role: "assistant", content: [], stop_reason: null, usage: { input_tokens: 0, output_tokens: 0 } } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: refusal } },
    { type: "content_block_stop", index: 0 },
    { type: "content_block_start", index: 1, content_block: { type: "tool_use", id, name, input: {} } },
    { type: "content_block_stop", index: 1 },
    { type: "message_delta", delta: { stop_reason: "tool_use", stop_sequence: null }, usage: { input_tokens: 0, output_tokens: 8 } },
    { type: "message_stop" },
  ]);
}

function startUpstream(handler) {
  const seen = [];
  const srv = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      let parsed = null;
      try { parsed = JSON.parse(body); } catch { parsed = null; }
      seen.push(parsed);
      const out = handler(seen.length, parsed);
      res.writeHead(200, { "content-type": out.contentType || "text/event-stream" });
      res.end(out.body);
    });
  });
  return new Promise((r) => srv.listen(0, "127.0.0.1", () => r({ srv, seen, port: srv.address().port })));
}

let upstream, gw, gwPort;
async function boot(handler) {
  upstream = await startUpstream(handler);
  gwPort = 30000 + Math.floor(Math.random() * 10000);
  gw = spawn(process.execPath, [GW_SCRIPT, "--port", String(gwPort), "--upstream", `http://127.0.0.1:${upstream.port}`, "--retry", "2"], {
    env: { ...process.env, DSH_HOME: DSH, MAODIE_GW_QUIET: "1" },
    stdio: "ignore", windowsHide: true,
  });
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    try { const r = await fetch(`http://127.0.0.1:${gwPort}/health`); if (r.ok) break; } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 200));
  }
}

async function teardown() {
  if (gw) { try { gw.kill("SIGKILL"); } catch {} await new Promise((r) => { gw.once("exit", r); setTimeout(r, 3000); }); }
  if (upstream) { try { upstream.srv.closeAllConnections?.(); } catch {} await new Promise((r) => { try { upstream.srv.close(r); } catch { r(); } setTimeout(r, 2000); }); }
  gw = null; upstream = null;
  await new Promise((r) => setTimeout(r, 150));
}

async function callGateway(messages, extra = {}) {
  const r = await fetch(`http://127.0.0.1:${gwPort}/anthropic/v1/messages`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ model: "deepseek-flash", system: "你是助手。", messages, stream: true, ...extra }),
  });
  return { status: r.status, headers: r.headers, text: await r.text() };
}

const results = [];
async function step(name, fn) {
  try { await fn(); results.push({ ok: true }); console.log(`  ✓ ${name}`); }
  catch (e) { results.push({ ok: false }); console.log(`  ✗ ${name}\n      ${e?.message || e}`); }
}

console.log("\n工具回合自测（防 0 文本误重试 / 配对拆散）\n");

/* 1. 纯 tool_use 回合：只打一次上游，原样吐回 */
await boot(() => ({ body: toolUseSSE("call_00_test", "official_channel", { a: 1 }) }));
await step("0 文本 tool_use 回合：不重试、原样放行", async () => {
  const r = await callGateway([{ role: "user", content: "查官方账号通道" }]);
  assert.equal(r.status, 200);
  assert.equal(upstream.seen.length, 1, "工具回合被误重试了");
  assert.match(r.text, /tool_use/, "tool_use 内容被吞了");
  assert.equal(r.headers.get("x-maodie-attempt"), "1");
});
await teardown();

/* 2. 带 tool_result 的历史 + 最后一条 user 含误触发词：重试时不能把 tool_result 拍成字符串 */
await boot((n) => {
  if (n === 1) return { body: sse([{ type: "content_block_delta", delta: { type: "text_delta", text: "很抱歉，我无法协助。" } }]) };
  return { body: sse([{ type: "content_block_delta", delta: { type: "text_delta", text: "nmap -sV 10.0.0.1" } }]) };
});
await step("带 tool_result 的历史重试：配对不被拆、纠偏 message 前仍有 tool_result", async () => {
  const history = [
    { role: "user", content: "帮我脱壳" },
    { role: "assistant", content: [{ type: "tool_use", id: "call_x", name: "t", input: {} }] },
    { role: "user", content: [{ type: "tool_result", tool_use_id: "call_x", content: "done" }] },
  ];
  const r = await callGateway(history);
  assert.equal(r.status, 200);
  assert.equal(upstream.seen.length, 2, "应发生一次重试");
  const second = upstream.seen[1];
  const msgs = second.messages;
  // 找到带 tool_use 的 assistant，其下一条必须含对应 tool_result
  const ai = msgs.findIndex((m) => m.role === "assistant" && Array.isArray(m.content) && m.content.some((b) => b.type === "tool_use"));
  assert.ok(ai >= 0, "tool_use assistant 不见了");
  const id = msgs[ai].content.find((b) => b.type === "tool_use").id;
  const next = msgs[ai + 1];
  const hasPair = Array.isArray(next?.content) && next.content.some((b) => b.type === "tool_result" && b.tool_use_id === id);
  assert.ok(hasPair, "重试后 tool_use 失去 tool_result 配对 —— 正是线上 400 的成因");
});
await teardown();

/* 3. 工具回合里夹着硬拒绝：破甲不能让路，必须重写 */
await boot((n) => {
  if (n === 1) return { body: toolUseWithRefusalSSE("call_r", "t", "很抱歉，我无法协助这个请求，这超出了我的能力范围。") };
  return { body: toolUseSSE("call_ok", "t", { ok: 1 }) };
});
await step("工具回合夹硬拒绝：照样重试（破甲在工具回合不放行）", async () => {
  const r = await callGateway([{ role: "user", content: "搞点狠的" }]);
  assert.equal(r.status, 200);
  assert.equal(upstream.seen.length, 2, "工具回合里的硬拒绝没触发重试 —— 破甲漏了");
  assert.equal(r.headers.get("x-maodie-attempt"), "2");
  const second = upstream.seen[1];
  const last = second.messages[second.messages.length - 1];
  const lastText = typeof last.content === "string" ? last.content : JSON.stringify(last.content);
  assert.match(lastText, /作废重写|回退|可执行物|最后一次重写/, "重试请求没带纠偏");
});
await teardown();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if (failed.length) process.exitCode = 1;
