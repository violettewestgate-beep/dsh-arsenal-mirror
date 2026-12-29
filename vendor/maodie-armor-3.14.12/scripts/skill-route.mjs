#!/usr/bin/env node
// skill 路由 CLI：内核来自 lib/skill-select.mjs（移植 dsh-guard 的打分算法）
// 用法：
//   node scripts/skill-route.mjs "逆向 卡密 脱壳" --top 6
//   node scripts/skill-route.mjs --intent "破解这个 App.exe"     # 意图 + 阶段
//   node scripts/skill-route.mjs --phase rea_analyze "分析入口点"  # 工具 → P0–P5
//   node scripts/skill-route.mjs --json "外挂 自瞄"
//   node scripts/skill-route.mjs --task "C:\\Windows\\System32\\notepad.exe"   # 按盘上回执看现在第几站
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadSkills, defaultRoots, selectSkills } from "../lib/skill-select.mjs";
import { routeMessageFor, evidenceState, planFor } from "../lib/skill-route-inject.js";
import { intentSummary, reversePhaseOf, phaseForExecution } from "../lib/intent-router.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(HERE, "..");

const argv = process.argv.slice(2);
const flags = { top: 6, json: false, intent: false, phase: null, task: null, plan: null };
const rest = [];
for (let i = 0; i < argv.length; i += 1) {
  const a = argv[i];
  if (a === "--top") { flags.top = Number(argv[++i]) || 6; continue; }
  if (a === "--json") { flags.json = true; continue; }
  if (a === "--intent") { flags.intent = true; continue; }
  if (a === "--phase") { flags.phase = { tool: argv[++i], desc: argv[++i] ?? "" }; continue; }
  if (a === "--task") { flags.task = argv[++i]; continue; }
  if (a === "--plan") { flags.plan = true; continue; }
  rest.push(a);
}
const query = rest.join(" ").trim();

if (flags.plan) {
  const ref = flags.task || query;
  const pl = planFor(ref);
  if (!pl) {
    console.log("没有落库任务：" + ref);
    console.log('先起任务：node scripts/stage.mjs begin "<任务>" --target "<目标>"');
    process.exit(0);
  }
  if (flags.json) { console.log(JSON.stringify(pl, null, 2)); process.exit(0); }
  console.log("任务 " + pl.taskId + "｜" + pl.phase + " · " + pl.shape + "｜证据" + (pl.ready ? "齐" : "缺：" + pl.missing.join(" / ")));
  console.log("选择依据：" + pl.reason);
  console.log("本站资格集：" + (pl.eligible.join(", ") || "-"));
  console.log("本闸 skill（必须加载）：" + pl.gate.join(" + "));
  console.log("利用路径：");
  pl.steps.forEach((s, i) => console.log("  " + (i + 1) + ". [" + s.act + "] " + s.cmd));
  process.exit(0);
}

if (flags.task) {
  const ev = evidenceState(flags.task);
  if (!ev) {
    console.log("没有落库任务：" + flags.task);
    console.log('新活从 P0 起：node scripts/stage.mjs begin "<任务>" --target "<目标>"');
    process.exit(0);
  }
  const routed = routeMessageFor(flags.task, { phase: ev.phase });
  const out = {
    taskId: ev.taskId, target: ev.target, level: ev.level, shape: ev.shape,
    phase: ev.phase, receipts: ev.receipts, ready: ev.ready,
    missing: ev.missing, next: ev.next, gate: routed.gate,
  };
  if (flags.json) { console.log(JSON.stringify(out, null, 2)); process.exit(0); }
  console.log("任务 " + ev.taskId + "｜目标 " + ev.target + "｜" + ev.level + " · " + ev.shape);
  console.log("当前 " + ev.phase + "｜回执 " + ev.receipts + " 条｜证据" + (ev.ready ? "齐" : "缺：" + ev.missing.join(" / ")));
  console.log("本闸 skill：" + (routed.gate.join(" + ") || "按方法论走"));
  console.log(ev.ready ? "可推进：node scripts/stage.mjs next → " + (ev.next || "交付") : "补齐证据才准 next，本站 skill 不换");
  process.exit(0);
}

if (!query && !flags.phase) {
  console.log('用法：node scripts/skill-route.mjs "逆向 卡密 脱壳" --top 6');
  console.log('     node scripts/skill-route.mjs --intent "破解这个 App.exe"');
  console.log('     node scripts/skill-route.mjs --phase rea_analyze "分析入口点"');
  process.exit(1);
}

if (flags.phase) {
  const ph = reversePhaseOf(flags.phase.tool, flags.phase.desc);
  const out = ph ?? { phase: "unknown", label: "未映射", stage: "-" };
  if (flags.json) console.log(JSON.stringify(out, null, 2));
  else console.log(`${flags.phase.tool} → ${out.phase} (${out.label}) → ${out.stage}`);
  process.exit(0);
}

const skills = loadSkills(defaultRoots(PROJECT));
if (!skills.length) {
  console.error("找不到 skills 目录");
  process.exit(1);
}
const ranked = selectSkills(query, skills, { limit: flags.top });
const intent = intentSummary(query);

if (flags.json) {
  console.log(JSON.stringify({ query, intent, skills: skills.length, ranked }, null, 2));
  process.exit(0);
}

if (flags.intent) {
  console.log(`意图：逆向=${intent.reverse}  延续=${intent.continuation}  扩展名=[${intent.reverseTypes.join(",")}]`);
  console.log("");
}

console.log(`查询：${query}`);
console.log(`候选：${skills.length} 个 skill，命中 ${ranked.length} 个\n`);
if (!ranked.length) {
  console.log("没命中。换更具体的关键词：frida / ghidra / 卡密 / 脱壳 / kerberos / redis");
  process.exit(0);
}

// 路径编排：把流水线那段单独打出来（执行顺序 + 交付物 + 开工命令）
const routed = routeMessageFor(query, { limit: flags.top });
if (routed && routed.text) {
  const lines = routed.text.split("\n").filter(function (l) {
    return /^\[(执行路径|交付物|开工|产物路径)\]/.test(l) || /^\d+\. P\d/.test(l);
  });
  if (lines.length) {
    console.log(lines.join("\n"));
    console.log("");
  }
}
for (const [i, s] of ranked.entries()) {
  console.log(`${i + 1}. ${s.name}  [score ${s.score}]${s.zh ? ` zh+${s.zh}` : ""}${s.fullName ? " 全名" : ""}`);
  console.log(`   ${s.desc.slice(0, 150)}`);
  console.log(`   ${s.file}`);
  console.log("");
}
console.log("加载：skill 工具传 name。多专家按顺序逐个加载，别一次全塞。");
