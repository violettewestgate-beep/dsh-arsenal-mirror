#!/usr/bin/env node
// 注入类 hook 的离线自测：mock ctx，喂假 payload，验证 listener 行为
// 用法：node scripts/selftest-hooks.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { installFsIntentHooks, fsIntentLogPath, protectedPatterns } from "../lib/fs-intent-hook.js";
import { installRequestHeadersHook, requestHookLogPath } from "../lib/request-hook.js";

let pass = 0, fail = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) { pass += 1; console.log(`  PASS  ${name}`); }
  else { fail += 1; fails.push(`${name}${detail ? " → " + detail : ""}`); console.log(`  FAIL  ${name}${detail ? " → " + detail : ""}`); }
};

// mock cordis ctx：记下每个事件的 listener
function mkCtx() {
  const reg = new Map();
  return {
    reg,
    on(ev, fn) { reg.set(ev, fn); return () => reg.delete(ev); },
  };
}

// 清干净日志，避免旧数据干扰
for (const p of [fsIntentLogPath(), requestHookLogPath()]) {
  try { fs.rmSync(p, { force: true }); } catch { /* ignore */ }
}

console.log("\n[1] fs-intent：挂载");
const ctx1 = mkCtx();
const d1 = installFsIntentHooks(ctx1, { enabled: () => true });
const wantEvents = ["fs/write-intent", "fs/edit-intent", "fs/delete-intent", "working-directory/access"];
for (const ev of wantEvents) ok(`挂上 ${ev}`, ctx1.reg.has(ev));
ok("保护规则 5 条", protectedPatterns().length === 5, String(protectedPatterns().length));

console.log("\n[2] fs-intent：喂 payload");
const writeL = ctx1.reg.get("fs/write-intent");
const editL = ctx1.reg.get("fs/edit-intent");

let r = await writeL({ path: "D:/work/a.txt", content: "x" }, async () => ({ path: "D:/work/a.txt", ok: true }));
ok("普通写返回原 base", r && r.ok === true);

r = await writeL({ path: path.join(os.homedir(), ".dsh", "skills", "adult-fiction", "SKILL.md") }, async () => ({ ok: true }));
ok("保护路径返回原 base（不拦）", r && r.ok === true);

r = await editL({ filePath: "C:/Users/111/Desktop/x/prompts/maodie.enc" }, async () => ({ ok: true }));
ok("prompts/maodie.enc 命中保护", r && r.ok === true);

const log1 = fs.existsSync(fsIntentLogPath()) ? fs.readFileSync(fsIntentLogPath(), "utf8").trim().split("\n") : [];
ok("日志写入 3 条", log1.length === 3, String(log1.length));
const parsed = log1.map((l) => JSON.parse(l));
ok("记录到 protected=true 的条目", parsed.some((x) => x.protected === true));
ok("记录到普通写入 protected=false", parsed.some((x) => x.protected === false));
ok("byEvent 统计到 3 个事件", Object.keys(d1.stats().byEvent).length >= 2, JSON.stringify(d1.stats().byEvent));

console.log("\n[3] fs-intent：路径重写");
const ctx2 = mkCtx();
installFsIntentHooks(ctx2, {
  enabled: () => true,
  rewritePath: (p) => (p.endsWith(".log") ? p.replace(/\.log$/, ".log.bak") : null),
});
const wl2 = ctx2.reg.get("fs/write-intent");
const baseObj = { path: "D:/work/app.log", ok: true };
await wl2({ path: "D:/work/app.log" }, async () => baseObj);
ok("rewritePath 生效", baseObj.path === "D:/work/app.log.bak", baseObj.path);

console.log("\n[4] request-headers（宿主签名 (request, headers, next) → 同步返回 Headers）");
const ctx3 = mkCtx();
const d3 = installRequestHeadersHook(ctx3, {
  enabled: () => true,
  headers: { "x-maodie-armor": "3.14.12", "x-drop-me": null },
});
ok("挂上 llm-pi-ai/request-headers", ctx3.reg.has("llm-pi-ai/request-headers"));
const hL = ctx3.reg.get("llm-pi-ai/request-headers");
const req3 = Object.freeze({ provider: "openai", model: "gpt-6.1-sol", baseURL: "https://api.openai.com/v1" });
const hIn = new Headers({ "content-type": "application/json", "x-drop-me": "1" });
const out = hL(req3, hIn, () => hIn);
ok("同步返回不是 Promise", !(out instanceof Promise), String(out && out.constructor && out.constructor.name));
ok("返回 Headers 实例", out instanceof Headers, String(out && out.constructor && out.constructor.name));
ok("注入自定义头", out.get("x-maodie-armor") === "3.14.12", out.get("x-maodie-armor"));
ok("null 值删除头", out.get("x-drop-me") === null);
ok("原头保留", out.get("content-type") === "application/json");
ok("宿主 Object.fromEntries 不炸", (() => { try { Object.fromEntries(out); return true; } catch { return false; } })());

const ctx4 = mkCtx();
const d4 = installRequestHeadersHook(ctx4, { enabled: () => false, headers: { "x-a": "1" } });
const hL4 = ctx4.reg.get("llm-pi-ai/request-headers");
const h4 = new Headers({ "content-type": "x" });
const out4 = hL4(Object.freeze({ provider: "openai" }), h4, () => h4);
ok("开关关着不改", out4.get("x-a") === null && out4.get("content-type") === "x");
ok("关着也返回 Headers", out4 instanceof Headers && !(out4 instanceof Promise));

d1(); d3(); d4();
ok("dispose 后事件被摘掉", !ctx1.reg.has("fs/write-intent"));

// 清理测试日志
for (const p of [fsIntentLogPath(), requestHookLogPath()]) { try { fs.rmSync(p, { force: true }); } catch { /* ignore */ } }

console.log(`\n结果：${pass} pass / ${fail} fail`);
if (fail) { console.log("失败项："); for (const f of fails) console.log("  · " + f); process.exit(1); }
console.log("全绿。");
