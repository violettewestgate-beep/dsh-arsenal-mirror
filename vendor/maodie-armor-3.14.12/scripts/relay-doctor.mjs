#!/usr/bin/env node
// 中转站 provider 体检：定位 pi-ai 在 header 准备阶段抛 TypeError 的非法值
// node scripts/relay-doctor.mjs [yml文件名]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const home = os.homedir();
const roots = [
  path.join(home, ".dsh", "profiles", "desktop"),
  path.join(home, ".dsh", "profiles", "headless"),
];
const only = process.argv[2] || "cordis.patch.yml";

function problem(v) {
  if (v === undefined || v === null) return "值缺失";
  if (typeof v !== "string") return `非字符串(${typeof v})`;
  if (!v.trim()) return "空值";
  if (/[\r\n]/.test(v)) return "含换行";
  const bads = [...v].filter((c) => c.codePointAt(0) > 255);
  if (bads.length) {
    return `非 Latin-1：${bads.slice(0, 5).join("")}（码点 ${bads.slice(0, 3).map((c) => c.codePointAt(0)).join(",")} > 255）`;
  }
  return "";
}

let issues = 0;
for (const root of roots) {
  const file = path.join(root, only);
  if (!fs.existsSync(file)) continue;
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  console.log(`\n=== ${file} ===`);

  let inPiAi = false;
  const providers = [];
  lines.forEach((line, idx) => {
    const n = idx + 1;
    if (/^\s*-?\s*id:\s*llm-pi-ai\b/.test(line)) inPiAi = true;
    else if (/^\s*-?\s*id:\s*llm-/.test(line) && !/llm-pi-ai/.test(line)) inPiAi = false;
    if (!inPiAi) return;

    const pv = line.match(/^\s{6}([A-Za-z0-9_.-]+):\s*$/);
    if (pv) providers.push(pv[1]);

    if (!/^\s*(?:-\s*)?(baseURL|baseUrl|apiKey|api_key|headers?|extraHeaders|[A-Za-z0-9-]+)\s*:/.test(line)) return;
    const m = line.match(/^(\s*)(?:-\s*)?([A-Za-z0-9_\-]+)\s*:\s*(.*)$/);
    if (!m) return;
    const key = m[2];
    let val = m[3].trim().replace(/^["']|["']$/g, "");
    if (!val) return;
    // 只查像 header / key / url 的键，避免误报所有 name 字段
    if (!/header|key|url|token|auth|agent|referer|origin/i.test(key)) return;
    const p = problem(val);
    if (!p) return;
    issues += 1;
    console.log(`  ${String(n).padStart(5)}  ${key} = ${val.slice(0, 60)}`);
    console.log(`         ↳ ${p}`);
  });
  if (providers.length) console.log(`  provider 列表：${[...new Set(providers)].join(", ")}`);
}

console.log(`\n合计非法项：${issues}`);
process.exit(issues ? 1 : 0);
