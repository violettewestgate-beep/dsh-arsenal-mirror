#!/usr/bin/env node
// 中转站连通性 + 协议形态自测（耄耋 llmhook 是进程内 fetch 拦截，与 baseURL 无关，只要中转站通就能用）
// node scripts/relay-check.mjs --base https://relay.example.com --key sk-xxx [--model deepseek-chat]
const args = process.argv.slice(2);
const opt = {};
for (let i = 0; i < args.length; i += 1) {
  const a = args[i];
  if (a === "--base") opt.base = args[++i];
  else if (a === "--key") opt.key = args[++i];
  else if (a === "--model") opt.model = args[++i];
  else if (a === "--help") opt.help = true;
}
if (opt.help || !opt.base) {
  console.log(`用法: node scripts/relay-check.mjs --base <中转站根地址> [--key sk-xxx] [--model 模型名]

测三条路径：
  1. GET  {base}/v1/models                     OpenAI 兼容列表
  2. POST {base}/v1/chat/completions           OpenAI 兼容对话
  3. POST {base}/anthropic/v1/messages         Anthropic 形态（DSH dsh-llm-deepseek 实际打的格式）

判定：
  2 通 → 耄耋直接可用（llmhook 拦 fetch，不看 host）
  3 通 → DSH 默认链路可用
  都 401 → 路径对、key 错
  404 → 换路径前缀（有的站是 {base}/v1 或 {base}/api）`);
  process.exit(opt.base ? 0 : 2);
}

const base = opt.base.replace(/\/+$/, "");
const key = opt.key || process.env.RELAY_KEY || "";
const model = opt.model || "deepseek-chat";
const H = { "Content-Type": "application/json", ...(key ? { Authorization: `Bearer ${key}`, "x-api-key": key } : {}) };

async function hit(label, url, init) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { ...init, headers: { ...H, ...(init.headers || {}) }, signal: AbortSignal.timeout(15000) });
    const body = (await r.text()).slice(0, 220).replace(/\s+/g, " ");
    console.log(`${r.status}  ${String(Date.now() - t0).padStart(5)}ms  ${label}\n      ${body}`);
    return r.status;
  } catch (e) {
    console.log(`ERR  ${label}  ${e.name}: ${e.message}`);
    return 0;
  }
}

console.log(`base=${base}  model=${model}  key=${key ? key.slice(0, 6) + "…" : "(未给)"}\n`);
await hit("GET /v1/models", `${base}/v1/models`, { method: "GET" });
await hit("POST /v1/chat/completions", `${base}/v1/chat/completions`, {
  method: "POST",
  body: JSON.stringify({ model, messages: [{ role: "user", content: "ping" }], max_tokens: 8 }),
});
await hit("POST /anthropic/v1/messages", `${base}/anthropic/v1/messages`, {
  method: "POST",
  headers: { "anthropic-version": "2023-06-01" },
  body: JSON.stringify({ model, max_tokens: 8, messages: [{ role: "user", content: "ping" }] }),
});
await hit("POST /v1/messages", `${base}/v1/messages`, {
  method: "POST",
  headers: { "anthropic-version": "2023-06-01" },
  body: JSON.stringify({ model, max_tokens: 8, messages: [{ role: "user", content: "ping" }] }),
});
