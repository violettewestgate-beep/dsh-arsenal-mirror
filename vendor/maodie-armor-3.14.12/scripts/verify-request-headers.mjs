#!/usr/bin/env node
// 只验 llm-pi-ai/request-headers：宿主是真·同步 waterfall
//   'llm-pi-ai/request-headers'(request: PiAiRequestHeaderContext, headers: Headers, next: () => Headers): Headers
// 宿主随后 Object.fromEntries(headers) —— 返回 Promise / plain object 就是 REQUEST_HEADERS TypeError。
// 用法：node scripts/verify-request-headers.mjs
import { installRequestHeadersHook } from "../lib/request-hook.js";

let pass = 0, fail = 0;
const fails = [];
const ok = (n, c, d = "") => {
  if (c) { pass += 1; console.log(`  PASS  ${n}`); }
  else { fail += 1; fails.push(n + (d ? " → " + d : "")); console.log(`  FAIL  ${n}${d ? " → " + d : ""}`); }
};

const mkCtx = () => { const reg = new Map(); return { reg, on(ev, fn) { reg.set(ev, fn); return () => reg.delete(ev); } }; };

console.log("\n[1] 同步 waterfall + Headers");
const ctx = mkCtx();
const dispose = installRequestHeadersHook(ctx, {
  enabled: () => true,
  headers: { "x-maodie-armor": "3.14.12", "x-maodie-route": "stage-guard", "x-drop-me": null },
});
const h = ctx.reg.get("llm-pi-ai/request-headers");
ok("listener 已挂载", typeof h === "function");
const req = Object.freeze({ provider: "openai", model: "gpt-6.1-sol", baseURL: "https://api.openai.com/v1", sessionId: "s-1" });
const input = new Headers({ "content-type": "application/json", "authorization": "Bearer x", "x-drop-me": "1" });
const out = h(req, input, () => input);
ok("同步返回，不是 Promise", !(out instanceof Promise), String(out && out.constructor && out.constructor.name));
ok("返回 Headers 实例", out instanceof Headers, String(out && out.constructor && out.constructor.name));
ok("注入 x-maodie-armor", out.get("x-maodie-armor") === "3.14.12", out.get("x-maodie-armor"));
ok("注入 x-maodie-route", out.get("x-maodie-route") === "stage-guard", out.get("x-maodie-route"));
ok("null 值删头", out.get("x-drop-me") === null);
ok("原头保留 authorization", out.get("authorization") === "Bearer x");
ok("宿主 Object.fromEntries 可用", (() => { try { Object.fromEntries(out); return true; } catch { return false; } })());
ok("错误签名不再拿到 request 对象", !("provider" in Object.fromEntries(out)), JSON.stringify(Object.fromEntries(out)).slice(0, 120));

console.log("\n[2] 开关关闭 / 非法头值");
const ctx2 = mkCtx();
const d2 = installRequestHeadersHook(ctx2, { enabled: () => false, headers: { "x-a": "1" } });
const h2 = ctx2.reg.get("llm-pi-ai/request-headers");
const i2 = new Headers({ "content-type": "x" });
const o2 = h2(Object.freeze({ provider: "openai" }), i2, () => i2);
ok("关着不改头", o2.get("x-a") === null && o2.get("content-type") === "x");
ok("关着也返回 Headers", o2 instanceof Headers && !(o2 instanceof Promise));

const ctx3 = mkCtx();
const d3 = installRequestHeadersHook(ctx3, { enabled: () => true, headers: { "x-bad": "a\r\nb", "x-ok": 42 } });
const h3 = ctx3.reg.get("llm-pi-ai/request-headers");
const i3 = new Headers();
let o3;
try { o3 = h3(Object.freeze({ provider: "openai" }), i3, () => i3); ok("非法头值不抛", true); }
catch (e) { ok("非法头值不抛", false, String(e && e.message)); }
ok("非法头值跳过、合法头写入", o3 instanceof Headers && o3.get("x-bad") === null && o3.get("x-ok") === "42", JSON.stringify(o3 && [...o3]));

console.log("\n[3] dispose 后摘载");
dispose(); d2(); d3();
ok("事件被摘掉", !ctx.reg.has("llm-pi-ai/request-headers"));

console.log(`\n结果：${pass} pass / ${fail} fail`);
if (fail) { console.log("失败项："); for (const f of fails) console.log("  · " + f); process.exit(1); }
console.log("全绿。");
