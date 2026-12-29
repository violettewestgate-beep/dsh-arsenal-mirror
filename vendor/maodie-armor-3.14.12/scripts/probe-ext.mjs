#!/usr/bin/env node
// 探测当前 DSH 宿主暴露的扩展点，并对比本项目已挂载的钩子，列出未使用的注入面
// 用法：node scripts/probe-ext.mjs [asar路径]
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

import { locate } from "../lib/dsh-locate.mjs";
const ASAR = process.env.DSH_APP_ASAR || locate().appAsar || "";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// 本项目已用的钩子（从源码扫出来，别手写维护）
function usedHooks() {
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name === ".git" || e.name === "vendor") continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(js|mjs)$/.test(e.name)) files.push(p);
    }
  };
  walk(ROOT);
  const used = new Map();
  const re = /["']((?:tools|agent|llm|system-prompt|approval|session|sandbox|compact|user-questions|runtime-context|client|webServer|http|message|turn|gate|context|model)[a-z-]*\/[a-z][a-z0-9-]*)["']/g;
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    let m;
    while ((m = re.exec(src))) {
      const k = m[1];
      if (!used.has(k)) used.set(k, []);
      if (!used.get(k).includes(f)) used.get(k).push(f);
    }
  }
  return used;
}

// 从 asar 里挖出所有 xxx/yyy 形态的字符串
function hostEvents() {
  const buf = fs.readFileSync(ASAR);
  const txt = buf.toString("latin1");
  const re = /["'`]((?:[a-z][a-z0-9-]*\/){1,2}[a-z][a-z0-9-]*)["'`]/g;
  const counts = new Map();
  let m;
  while ((m = re.exec(txt))) {
    const k = m[1];
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return counts;
}

const PREFIX = /^(tools|agent|llm|system-prompt|approval|session|sandbox|compact|user-questions|runtime|client|webServer|http|message|turn|step|tool|gate|context|model|prompt|skill|store|config|plugin|profile|workspace|file|subagent|workflow)\//;

console.log(`asar: ${ASAR}`);
console.log(`大小: ${(fs.statSync(ASAR).size / 1048576).toFixed(1)} MB\n`);

const host = hostEvents();
const used = usedHooks();

const hostCand = [...host.entries()]
  .filter(([k, v]) => PREFIX.test(k) && v >= 1)
  .sort((a, b) => b[1] - a[1]);

console.log(`=== 宿主里出现的事件名（${hostCand.length} 个，按频次）===`);
for (const [k, v] of hostCand) {
  const tag = used.has(k) ? "已用" : "    ";
  console.log(`  ${String(v).padStart(4)}  ${tag}  ${k}`);
}

console.log(`\n=== 项目已用（${used.size} 个）===`);
for (const [k, files] of [...used.entries()].sort()) {
  console.log(`  ${k}   ← ${files.map((f) => path.relative(ROOT, f)).slice(0, 3).join(", ")}`);
}

const unused = hostCand.filter(([k]) => !used.has(k)).map(([k]) => k);
console.log(`\n=== 未使用的候选注入点（${unused.length} 个）===`);
for (const k of unused) console.log("  " + k);
