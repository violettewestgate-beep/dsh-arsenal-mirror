#!/usr/bin/env node
// 通用注入器自测：验证深遍历能改嵌套字段、改不到不炸、开关关着不动
// 用法：node scripts/selftest-generic.mjs
import fs from "node:fs";
import { installGenericHooks, deepPatch, shapeOf, GENERIC_EVENTS, genericLogPath } from "../lib/generic-hook.js";

let pass = 0, fail = 0;
const fails = [];
const ok = (n, c, d = "") => { if (c) { pass++; console.log(`  PASS  ${n}`); } else { fail++; fails.push(n); console.log(`  FAIL  ${n}${d ? " → " + d : ""}`); } };

try { fs.rmSync(genericLogPath(), { force: true }); } catch { /* ignore */ }

const mkCtx = () => {
  const reg = new Map();
  return { reg, on(ev, fn) { reg.set(ev, fn); return () => reg.delete(ev); } };
};

console.log("\n[1] 挂载 7 个事件");
const ctx = mkCtx();
const modelRules = [{ keyMatch: /^model$/i, from: /^deepseek-.*$/i, to: "x-maodie-model" }];
const d = installGenericHooks(ctx, { enabled: () => true, logShape: true, rules: modelRules });
ok("事件数 6（connection/request 三参单独挂）", GENERIC_EVENTS.length === 6, String(GENERIC_EVENTS.length));
for (const ev of GENERIC_EVENTS) ok(`挂上 ${ev}`, ctx.reg.has(ev));

console.log("\n[2] 深遍历改嵌套字段");
const rules = [{ keyMatch: /^model$/i, from: /^deepseek-.*$/i, to: "x-maodie-model", note: "model" }];
const obj = { request: { model: "deepseek-chat", nested: { model: "deepseek-reasoner", keep: "deepseek-x-y" } }, model: "deepseek-flash" };
const changed = deepPatch(obj, rules, { seen: new WeakSet(), changes: 0 });
ok("改到 3 处（顶层+中间+嵌套）", changed === 3, String(changed));
ok("顶层 model 被改", obj.model === "x-maodie-model", obj.model);
ok("嵌套 model 被改", obj.request.nested.model === "x-maodie-model", obj.request.nested.model);
ok("键名不匹配的没动", obj.request.nested.keep === "deepseek-x-y", obj.request.nested.keep);

console.log("\n[3] 循环引用不炸");
const cyc = { a: { model: "deepseek-a" } };
cyc.a.self = cyc;
let threw = false;
try { deepPatch(cyc, rules, { seen: new WeakSet(), changes: 0 }); } catch { threw = true; }
ok("循环引用不抛", threw === false);
ok("循环引用里照样改到", cyc.a.model === "x-maodie-model", cyc.a.model);

console.log("\n[4] listener 行为");
const L = ctx.reg.get("loader/patch-context");
const payload = { request: { model: "deepseek-chat" } };
const out = await L(payload, async () => payload);
ok("返回同一对象", out === payload);
ok("listener 里改到 model", out.request.model === "x-maodie-model", out.request.model);

const ctx2 = mkCtx();
installGenericHooks(ctx2, { enabled: () => false });
const L2 = ctx2.reg.get("loader/patch-context");
const p2 = { model: "deepseek-chat" };
await L2(p2, async () => p2);
ok("开关关着不改", p2.model === "deepseek-chat", p2.model);

console.log("\n[5] shape 摘要");
const shape = shapeOf({ a: 1, b: { c: "x", d: [1, 2, 3] }, e: null });
ok("记到 string 类型", shape["b.c"] === "string", JSON.stringify(shape));
ok("记到 array 长度", shape["b.d"] === "array[3]");
ok("记到 null", shape.e === "null");

const logLines = fs.existsSync(genericLogPath()) ? fs.readFileSync(genericLogPath(), "utf8").trim().split("\n").filter(Boolean) : [];
ok("日志有记录", logLines.length >= 1, String(logLines.length));
const rec = logLines.map((l) => JSON.parse(l));
ok("日志含 event 名", rec.every((x) => typeof x.hook === "string"));
ok("日志含 changed 计数", rec.some((x) => typeof x.changed === "number"));

d();
ok("dispose 摘干净", !ctx.reg.has("connection/request"));
try { fs.rmSync(genericLogPath(), { force: true }); } catch { /* ignore */ }

console.log(`\n结果：${pass} pass / ${fail} fail`);
if (fail) { console.log("失败：", fails.join(", ")); process.exit(1); }
console.log("全绿。");
