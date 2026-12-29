#!/usr/bin/env node
// 从会话记录里挖出「UI 里选过的 provider 名」，和 profile 对比，输出差集
// node scripts/relay-list-used.mjs [--profile desktop] [--limit 10]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

const args = process.argv.slice(2);
const get = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const profile = get("--profile", "desktop");
const limit = Number(get("--limit", "10"));
const home = os.homedir();

/* profile 里已配的 provider */
const file = path.join(home, ".dsh", "profiles", profile, "cordis.patch.yml");
const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
const idIdx = lines.findIndex((l) => /^\s*-?\s*id:\s*llm-pi-ai\b/.test(l));
const provIdx = lines.findIndex((l, i) => i > idIdx && /^\s{4}providers:\s*$/.test(l));
let provEnd = provIdx + 1;
while (provEnd < lines.length && !(lines[provEnd].trim() && lines[provEnd].match(/^ */)[0].length <= 4)) provEnd += 1;
const have = lines.slice(provIdx + 1, provEnd)
  .map((l) => l.match(/^\s{6}([A-Za-z0-9_.-]+):\s*$/)).filter(Boolean).map((m) => m[1]);
console.log(`profile(${profile}) 已配 provider: ${have.join(", ")}`);

/* 会话里出现过的 provider */
const zstdOk = typeof zlib.zstdDecompressSync === "function";
console.log(`zstd 解压支持: ${zstdOk}`);
const hits = new Map();
const sessRoot = path.join(home, ".dsh", "sessions");

function scanFile(p) {
  try {
    const raw = fs.readFileSync(p);
    const text = p.endsWith(".zstd") ? (zstdOk ? zlib.zstdDecompressSync(raw).toString("utf8") : "") : raw.toString("utf8");
    if (!text) return;
    for (const m of text.matchAll(/"provider"\s*:\s*"([A-Za-z0-9_.-]+)"/g)) {
      hits.set(m[1], (hits.get(m[1]) || 0) + 1);
    }
  } catch { /* skip */ }
}
function walk(d, depth) {
  if (depth > 5) return;
  let ents = [];
  try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { walk(p, depth + 1); continue; }
    if (/\.(zstd|jsonl|json)$/.test(e.name)) scanFile(p);
  }
}
walk(sessRoot, 0);

const used = [...hits.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
console.log(`\n会话里出现过 ${hits.size} 个 provider：`);
for (const [name, n] of used) {
  const flag = have.includes(name) ? "已配" : "★缺配置";
  console.log(`  ${flag.padEnd(6)} ${name}  (${n} 次)`);
}
const missing = [...hits.keys()].filter((x) => !have.includes(x));
console.log(`\n缺配置: ${missing.join(", ") || "(无)"}`);
if (missing.length) {
  console.log(`补法: node scripts\\relay-sync-providers.mjs --names ${missing.join(",")} --from ${have[0] || "openai"}`);
}
