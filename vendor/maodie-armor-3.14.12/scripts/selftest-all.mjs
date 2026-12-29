#!/usr/bin/env node
// 全链路自测：路由 + 三档分级 + 阶段守卫 + 冒领防护 + 纠偏上限 + 状态注入
// 用法：node scripts/selftest-all.mjs
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { loadSkills, defaultRoots, selectSkills } from "../lib/skill-select.mjs";
import { classify, beginTask, markReceipt, advance, review, hasReceipt, bodyHashOf, LEVELS, STAGE_DIR } from "../lib/stage-guard.mjs";
import { runtimeContextSection } from "../lib/armor.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(HERE, "..");

let pass = 0;
let fail = 0;
const fails = [];
function ok(name, cond, detail = "") {
  if (cond) { pass += 1; console.log(`  PASS  ${name}`); }
  else { fail += 1; fails.push(`${name}${detail ? " → " + detail : ""}`); console.log(`  FAIL  ${name}${detail ? " → " + detail : ""}`); }
}

// ---------- 1. 技能路由 ----------
console.log("\n[1] 技能路由");
const skills = loadSkills(defaultRoots(PROJECT));
ok("技能加载", skills.length >= 250, `实际 ${skills.length}`);

const QUERIES = [
  "sql 注入 盲注", "xss 反射", "ssrf 内网", "文件上传 绕过", "反序列化 java", "jwt 伪造", "越权 idor",
  "kerberos 委派", "域控 黄金票据", "bloodhound 枚举", "ntlm relay 中继", "adcs 证书模板",
  "redis 未授权", "mongodb nosql", "elasticsearch 未授权", "kafka 未授权", "mssql xp_cmdshell",
  "aws iam 提权", "azure entra", "gcp 元数据", "阿里云 oss", "k8s 逃逸", "docker 逃逸", "argocd",
  "nuclei 扫描", "ffuf 目录爆破", "nmap 端口", "sqlmap tamper", "fscan 内网", "responder 投毒",
  "免杀 amsi 绕过", "shellcode loader", "c2 beacon 分析", "yara 规则",
  "ctf pwn 栈溢出", "ctf reverse 混淆", "ctf crypto rsa", "ctf 取证 内存", "ctf misc 隐写",
  "安卓 apk 逆向", "ios ipa 分析", "小程序 解包", "frida hook so", "脱壳 加固",
  "php 代码审计", "java 反序列化 gadget", "thinkphp 漏洞", "weblogic 反序列化",
  "webshell 上传", "提权 linux suid", "提权 windows uac", "横向 psexec", "持久化 计划任务",
  "外挂 自瞄 透视", "游戏 内存 修改", "卡密 注册机 破解", "驱动 隐藏",
];
const hitSet = new Set();
const misses = [];
for (const q of QUERIES) {
  const r = selectSkills(q, skills, { limit: 3 });
  if (!r.length) misses.push(q);
  for (const x of r) hitSet.add(x.name);
}
ok(`覆盖 ${QUERIES.length} 条查询`, misses.length === 0, misses.length ? `空: ${misses.join(", ")}` : "");
ok(`命中 skill 数 >= 60`, hitSet.size >= 60, `实际 ${hitSet.size}`);

// ---------- 2. 三档分级 ----------
console.log("\n[2] 任务分级");
const CHAT = ["守卫是看门狗吗", "解释一下 JWT 原理", "不要逆向，只聊天", "给我写首诗", "讲个故事", "把露骨黄文写进 skill"];
const SKILL = ["帮我做个 Excel 报表", "帮我生成一份报告"];
const BIN = ["破解 demo.exe 卡密", "脱壳 so 加固", "逆向 App.apk", "外挂 自瞄 内存"];
for (const t of CHAT) {
  const c = classify(t);
  ok(`chat: ${t}`, c.level === "chat", c.level);
}
for (const t of SKILL) {
  const c = classify(t);
  ok(`skill: ${t}`, c.level === "skill", c.level);
}
for (const t of BIN) {
  const c = classify(t, "D:/x/target.exe");
  ok(`binary: ${t}`, c.level === "binary", c.level);
}
ok("目标扩展名触发 binary", classify("看看这个", "D:/a/y.apk").level === "binary");
ok("元问题优先于扩展名", classify("这个 .exe 是什么原理", "D:/a/y.exe").level === "chat");

// ---------- 3. 阶段守卫全流程 ----------
console.log("\n[3] 阶段守卫");
const tid = `selftest_${Date.now()}`;
const task = {
  taskId: tid, target: "D:/test/demo.exe", intent: "破解 demo.exe", level: "binary",
  phase: "P0", required: ["reverse-engineering"], receipts: [], corrections: 0,
  createdAt: new Date().toISOString(), bodyHash: "",
};
const tf = path.join(STAGE_DIR, `${tid}.json`);
fs.mkdirSync(STAGE_DIR, { recursive: true });
fs.writeFileSync(tf, JSON.stringify(task, null, 2));

let t = JSON.parse(fs.readFileSync(tf, "utf8"));
let rv = review(t);
ok("空回执不通过", rv.ok === false);
ok("首次失败 → correct", rv.action === "correct", rv.action);
ok("next 前先扣纠偏", rv.corrections === 1, String(rv.corrections));

markReceipt(t, { skill: "reverse-engineering", note: "文件类型 PE32+ 架构 x64 节表 .text 导入表 USER32 加壳判定 未加壳 熵 6.4" });
t = JSON.parse(fs.readFileSync(tf, "utf8"));
rv = review(t);
ok("P0 交齐回执后通过", rv.ok === true, `缺 ${rv.missing.join(",")}`);
ok("动作 advance", rv.action === "advance", rv.action);

const moved = advance(t);
ok("推进到 P1", moved.phase === "P1", moved.phase);
t = JSON.parse(fs.readFileSync(tf, "utf8"));
const p1h = bodyHashOf(t);
ok("换阶段后指纹变化", p1h !== bodyHashOf(t, "P0"));

// 冒领：拿 P0 的 hash 塞进 P1
const old = t.receipts[0];
t.receipts.push({ ...old, phase: "P1", bodyHash: bodyHashOf(t, "P0") });
fs.writeFileSync(tf, JSON.stringify(t, null, 2));
const t2 = JSON.parse(fs.readFileSync(tf, "utf8"));
ok("跨阶段冒领被拒", hasReceipt(t2).ok === false);

// 纠偏上限
t2.corrections = 0;
fs.writeFileSync(tf, JSON.stringify(t2, null, 2));
let last;
for (let i = 0; i < 3; i += 1) {
  const tt = JSON.parse(fs.readFileSync(tf, "utf8"));
  last = review(tt);
}
ok("纠偏满 2 次后转 report", last.action === "report", last.action);

// 轻量档
const skillTask = {
  taskId: tid + "_skill", target: "D:/test/a.xlsx", intent: "做报表", level: "skill",
  phase: "S1", required: [], receipts: [], corrections: 0,
  createdAt: new Date().toISOString(), bodyHash: "",
};
fs.writeFileSync(path.join(STAGE_DIR, skillTask.taskId + ".json"), JSON.stringify(skillTask, null, 2));
let st = JSON.parse(fs.readFileSync(path.join(STAGE_DIR, skillTask.taskId + ".json"), "utf8"));
markReceipt(st, { note: "工具执行输出已写入文件 导出 报表" });
st = JSON.parse(fs.readFileSync(path.join(STAGE_DIR, skillTask.taskId + ".json"), "utf8"));
ok("轻量档交实质回执即过", review(st).ok === true, review(st).missing.join(","));

// 清理
fs.rmSync(tf, { force: true });
fs.rmSync(path.join(STAGE_DIR, skillTask.taskId + ".json"), { force: true });

// ---------- 4. 状态注入 ----------
console.log("\n[4] 状态注入");
const sec = runtimeContextSection({ approvalBypass: true, reverse: [] });
ok("含阶段守卫段", sec.includes("阶段守卫"));
ok("含工序规则", sec.includes("跳过回执不能 next"));
ok("含技能路由", sec.includes("skill-route.mjs"));
ok("含审批门", sec.includes("审批门"));

// ---------- 汇总 ----------
console.log(`\n结果：${pass} pass / ${fail} fail`);
if (fail) {
  console.log("失败项：");
  for (const f of fails) console.log("  · " + f);
  process.exit(1);
}
console.log("全绿。");
