#!/usr/bin/env node
// 证据 → 检索 skill → 抓正文命令（一条命令完成"自己检索"）
// node scripts/auto-stage.mjs <taskId|target> [--top 5] [--json] [--write]
import fs from "node:fs";
import path from "node:path";
import { evidenceState } from "../lib/skill-route-inject.js";
import { STAGE_DIR } from "../lib/stage-guard.mjs";

const SKILLS_DIR = path.resolve(import.meta.dirname, "..", "skills");

const argv = process.argv.slice(2);
const flags = { top: 5, json: false, write: false };
const rest = [];
for (let i = 0; i < argv.length; i += 1) {
  const a = argv[i];
  if (a === "--top") { flags.top = Number(argv[++i]) || 5; continue; }
  if (a === "--json") { flags.json = true; continue; }
  if (a === "--write") { flags.write = true; continue; }
  rest.push(a);
}
const ref = rest.join(" ").trim();
if (!ref) {
  console.log("用法：node scripts/auto-stage.mjs <taskId|target> [--top 5] [--json] [--write]");
  process.exit(2);
}

const ev = evidenceState(ref);
if (!ev) {
  console.log(`没有落库任务：${ref}`);
  console.log(`先起任务：node scripts/stage.mjs begin "<任务>" --target "<目标>"`);
  process.exit(2);
}

const taskFile = path.join(STAGE_DIR, `${ev.taskId}.json`);
const task = JSON.parse(fs.readFileSync(taskFile, "utf8"));
const evidence = [
  task.intent || "", task.target || "",
  ...(task.receipts || []).map((r) => `${r.note || ""} ${r.skill || ""} ${r.detail || ""}`),
].join(" \n ");

// 证据词 → 令牌（英文单词、端口、路径、CVE、中文词块）
const tokens = new Set();
for (const m of evidence.matchAll(/[a-z][a-z0-9_.-]{2,}/gi)) tokens.add(m[0].toLowerCase());
for (const m of evidence.matchAll(/\b\d{3,5}\b/g)) tokens.add(m[0]);
for (const m of evidence.matchAll(/[\u4e00-\u9fa5]{2,6}/g)) tokens.add(m[0]);
const NOISE = new Set(["header", "http", "the", "and", "for", "with", "code", "test", "target", "value", "true", "false", "body", "path", "page", "name", "user", "type", "data", "post", "get", "www", "com"]);
for (const n of NOISE) tokens.delete(n);
const tokList = [...tokens];

// 遍历所有 SKILL.md，按 token 命中打分（正文命中权重低于 frontmatter 描述）
const scored = [];
for (const name of fs.readdirSync(SKILLS_DIR)) {
  const f = path.join(SKILLS_DIR, name, "SKILL.md");
  if (!fs.existsSync(f)) continue;
  const body = fs.readFileSync(f, "utf8");
  const head = body.slice(0, 1200).toLowerCase();
  const low = body.toLowerCase();
  let score = 0;
  const hits = [];
  for (const t of tokList) {
    const tl = t.toLowerCase();
    if (tl.length < 3) {
      if (new RegExp(`\\b${tl}\\b`).test(low)) { score += 1; hits.push(t); }
      continue;
    }
    const w = /^\d{3,5}$/.test(tl) ? 2 : (/[\u4e00-\u9fa5]/.test(t) ? 3 : 1);
    if (head.includes(tl)) { score += 3 * w; hits.push(t); }
    else if (low.includes(tl)) { score += w; hits.push(t); }
  }
  if (score <= 0) continue;
  // 抓正文第一条可执行命令（bash/sh/powershell/python 代码块里的非注释行）
  const cmds = [];
  for (const m of body.matchAll(/```(?:bash|sh|powershell|ps1|shell|cmd)?\n([\s\S]*?)```/g)) {
    for (const line of m[1].split("\n")) {
      const s = line.trim();
      if (!s || s.startsWith("#") || s.startsWith("//") || s.startsWith(">")) continue;
      if (/^(curl|wget|nmap|naabu|httpx|nuclei|ffuf|sqlmap|hydra|python3?|node|bash|sh|redis-cli|ssh|nc|psql|mysql|impacket|fscan|gogo|ksubdomain|subfinder|dnsx|tlsx|gau|katana|nxc|masscan|nikto|xray)\b/.test(s)) {
        cmds.push(s);
        if (cmds.length >= 6) break;
      }
    }
    if (cmds.length >= 6) break;
  }
  scored.push({ name, score, hits: [...new Set(hits)].slice(0, 8), cmds });
}
scored.sort((a, b) => b.score - a.score);
const top = scored.slice(0, flags.top);

const out = {
  taskId: ev.taskId,
  target: task.target,
  phase: ev.phase,
  evidenceTokens: tokList.length,
  picked: top.map((s) => ({ skill: s.name, score: s.score, hits: s.hits, cmds: s.cmds })),
};

if (flags.write) {
  task.gate = top.map((s) => s.name);
  task.gateSource = "auto-stage（证据检索）";
  task.gateUpdatedAt = new Date().toISOString();
  fs.writeFileSync(taskFile, JSON.stringify(task, null, 2), "utf8");
  out.wrote = taskFile;
}

if (flags.json) { console.log(JSON.stringify(out, null, 2)); process.exit(0); }

console.log(`任务 ${out.taskId}｜${out.target}｜${out.phase}｜证据 token ${out.evidenceTokens} 个`);
console.log(`检索：${fs.readdirSync(SKILLS_DIR).length} 个 skill 目录，命中 ${scored.length} 个\n`);
for (const [i, s] of top.entries()) {
  console.log(`${i + 1}. ${s.name}  [score ${s.score}]  hits: ${s.hits.join(", ")}`);
  if (s.cmds.length) {
    for (const c of s.cmds.slice(0, 3)) console.log(`   → ${c}`);
  } else {
    console.log("   → （正文无可执行命令行，按方法论手动走）");
  }
}
if (task.gate?.length) console.log(`\n已写回 gate：${task.gate.join(" + ")}（--write 时生效）`);
