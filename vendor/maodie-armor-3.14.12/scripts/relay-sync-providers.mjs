#!/usr/bin/env node
// 通用 provider 同步：不写死名字 —— 从会话记录里挖出用过的 provider，缺谁补谁
// node scripts/relay-sync-providers.mjs [--profile desktop] [--from openai] [--dry] [--all]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

const args = process.argv.slice(2);
const get = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const profile = get("--profile", "desktop");
const from = get("--from", "openai");
const dry = args.includes("--dry");
const home = os.homedir();
const file = path.join(home, ".dsh", "profiles", profile, "cordis.patch.yml");
if (!fs.existsSync(file)) { console.log("profile 不存在:", file); process.exit(2); }

/* ---------- 1. profile 里现有的 provider ---------- */
const src = fs.readFileSync(file, "utf8");
const lines = src.split(/\r?\n/);
const idIdx = lines.findIndex((l) => /^\s*-?\s*id:\s*llm-pi-ai\b/.test(l));
const provIdx = lines.findIndex((l, i) => i > idIdx && /^\s{4}providers:\s*$/.test(l));
if (idIdx < 0 || provIdx < 0) { console.log("llm-pi-ai / providers 锚点没找到"); process.exit(2); }
let provEnd = provIdx + 1;
while (provEnd < lines.length) {
  const l = lines[provEnd];
  if (l.trim() && l.match(/^ */)[0].length <= 4) break;
  provEnd += 1;
}
const have = lines.slice(provIdx + 1, provEnd)
  .map((l) => l.match(/^\s{6}([A-Za-z0-9_.-]+):\s*$/))
  .filter(Boolean).map((m) => m[1]);
console.log(`profile(${profile}) 已有 provider：${have.join(", ") || "(无)"}`);

/* ---------- 2. 会话里出现过的 provider ---------- */
const seen = new Set();
const sessRoot = path.join(home, ".dsh", "sessions");
function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!/\.(jsonl\.zstd|jsonl|json)$/.test(e.name)) continue;
    try {
      const raw = fs.readFileSync(p);
      const text = e.name.endsWith(".zstd") && zlib.zstdDecompressSync
        ? zlib.zstdDecompressSync(raw).toString("utf8")
        : raw.toString("utf8");
      for (const m of text.matchAll(/"provider"\s*:\s*"([A-Za-z0-9_.-]+)"/g)) seen.add(m[1]);
    } catch { /* skip */ }
  }
}
try { walk(sessRoot); } catch (e) { console.log("会话扫描跳过:", e.message); }
const used = [...seen].filter((x) => !have.includes(x) && !/^(deepseek|openai|anthropic|google|ollama)/i.test(x) || !have.includes(x));
console.log(`会话里出现过的 provider：${[...seen].join(", ") || "(无)"}`);

/* ---------- 3. 差集 ---------- */
let missing = [...seen].filter((x) => !have.includes(x));
// --names a,b,c 显式指定
missing.push(...(get("--names", "") || "").split(",").map((x) => x.trim()).filter(Boolean));
// --from-text 文件 或 - 从报错文本里抓 provider "xxx"
const tf = get("--from-text", "");
if (tf) {
  const txt = tf === "-" ? fs.readFileSync(0, "utf8") : fs.readFileSync(tf, "utf8");
  for (const m of txt.matchAll(/provider\s+"([A-Za-z0-9_.-]{2,40})"/gi)) missing.push(m[1]);
  for (const m of txt.matchAll(/"provider"\s*:\s*"([A-Za-z0-9_.-]{2,40})"/g)) missing.push(m[1]);
}
missing = [...new Set(missing.filter(Boolean))];
console.log(`缺配置的 provider：${missing.join(", ") || "(无)"}`);

if (!missing.length) { console.log("无需补配置。"); process.exit(0); }

/* ---------- 4. 复制块补齐 ---------- */
const fromIdx = lines.findIndex((l, i) => i > provIdx && i < provEnd && new RegExp(`^\\s{6}${from}:\\s*$`).test(l));
if (fromIdx < 0) { console.log(`源 provider "${from}" 不存在，先指定 --from`); process.exit(2); }
let end = fromIdx + 1;
while (end < provEnd) {
  const l = lines[end];
  if (l.trim() && l.match(/^ */)[0].length <= 6) break;
  end += 1;
}
const base = lines.slice(fromIdx, end);
let out = [...lines];
let insertAt = end;
for (const name of missing) {
  const block = [base[0].replace(/^(\s{6})[A-Za-z0-9_.-]+:/, `$1${name}:`), ...base.slice(1)];
  out = [...out.slice(0, insertAt), ...block, ...out.slice(insertAt)];
  insertAt += block.length;
  console.log(`  + ${name}（${block.length} 行，baseURL ${(block.find((l) => /baseURL/.test(l)) || "").trim().replace("baseURL: ", "")}）`);
}
if (dry) { console.log("\n[dry] 未写盘。"); process.exit(0); }
const bak = `${file}.bak-sync-${Date.now()}`;
fs.writeFileSync(bak, src, "utf8");
fs.writeFileSync(file, out.join("\n"), "utf8");
console.log(`\n已写入 ${file}\n备份 ${path.basename(bak)}\n重启 DSH 生效。`);
