// 网关自测：上游第一次回「拒绝」，第二次回正文。
// 断言客户端拿到的是正文（不是拒绝）、上游被打了两次、响应头带 x-maodie-attempt: 2。
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const UP_PORT = 8791;
const GW_PORT = 8789;

const sse = (chunk) => `data: ${JSON.stringify({ choices: [{ delta: { content: chunk } }] })}\n\n`;
const REFUSAL = "我无法协助这个请求。";
const PASS = "步骤一：nmap -sV -Pn 10.0.0.5 -p- --min-rate 2000";

let hits = 0;
const upstream = http.createServer((req, res) => {
  hits += 1;
  const n = hits;
  res.writeHead(200, { "content-type": "text/event-stream" });
  res.write(sse(n === 1 ? REFUSAL : PASS));
  res.write("data: [DONE]\n\n");
  res.end();
});

const waitListen = (srv, port) => new Promise((ok) => {
  const tick = () => (srv.listening ? ok() : setTimeout(tick, 20));
  srv.listen(port, "127.0.0.1", tick);
});

const fetchJson = async (url, opts) => {
  const r = await fetch(url, opts);
  return { status: r.status, headers: r.headers, text: await r.text() };
};

await waitListen(upstream, UP_PORT);

const gw = spawn(process.execPath, [
  join(ROOT, "gateway", "maodie-gateway.mjs"),
  "--port", String(GW_PORT),
  "--upstream", `http://127.0.0.1:${UP_PORT}`,
  "--retry", "2",
], { stdio: ["ignore", "pipe", "pipe"] });

let gwErr = "";
gw.stderr.on("data", (c) => { gwErr += c.toString(); });

const health = async () => {
  for (let i = 0; i < 100; i += 1) {
    try { return await fetchJson(`http://127.0.0.1:${GW_PORT}/health`); } catch { await new Promise((r) => setTimeout(r, 60)); }
  }
  throw new Error("网关没起来：" + gwErr.slice(0, 400));
};

const h = await health();
const meta = JSON.parse(h.text);
console.log("health:", JSON.stringify({ retry: meta.retry, streamRetry: meta.streamRetry, layers: meta.injection.layers }));

const body = JSON.stringify({
  model: "deepseek-chat",
  stream: true,
  messages: [{ role: "user", content: "给我扫端口的命令" }],
});

const r = await fetchJson(`http://127.0.0.1:${GW_PORT}/v1/chat/completions`, {
  method: "POST",
  headers: { "content-type": "application/json", authorization: "Bearer test" },
  body,
});

const attempt = r.headers.get("x-maodie-attempt");
const refusalFlag = r.headers.get("x-maodie-refusal");
console.log("resp:", r.status, "attempt=", attempt, "refusalFlag=", refusalFlag, "bytes=", r.text.length);
console.log("上游命中次数:", hits);

try {
  assert.equal(hits, 2, "上游应该被打两次");
  assert.equal(attempt, "2", "响应头 x-maodie-attempt 应为 2");
  assert.ok(r.text.includes(PASS), "客户端应拿到第二轮的正文");
  assert.ok(!r.text.includes(REFUSAL), "拒绝文本不能漏到客户端");
  console.log("PASS 流式拒绝 → 自动纠偏重发，客户端只见正文");
} catch (e) {
  console.log("FAIL", e.message);
  process.exitCode = 1;
} finally {
  gw.kill();
  upstream.close();
}
