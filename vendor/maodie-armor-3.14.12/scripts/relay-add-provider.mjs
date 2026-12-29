#!/usr/bin/env node
// 给 llm-pi-ai 补一个 provider 块（UI 里选的 provider 名没落到 profile 时用这个补）
// node scripts/relay-add-provider.mjs coldcoffeegpt [--from openai] [--profile desktop|headless] [--dry]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith("--"));
const get = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
if (!name) { console.log("用法: node scripts/relay-add-provider.mjs <provider名> [--from openai] [--profile desktop] [--dry]"); process.exit(2); }
const from = get("--from", "openai");
const profile = get("--profile", "desktop");
const dry = args.includes("--dry");

const file = path.join(os.homedir(), ".dsh", "profiles", profile, "cordis.patch.yml");
if (!fs.existsSync(file)) { console.log("profile 不存在:", file); process.exit(2); }
let src = fs.readFileSync(file, "utf8");
const lines = src.split(/\r?\n/);

// 定位 llm-pi-ai 段 → providers: → 源 provider 块
let start = lines.findIndex((l) => /^\s*-?\s*id:\s*llm-pi-ai\b/.test(l));
if (start < 0) { console.log("profile 里没有 llm-pi-ai 段"); process.exit(2); }
let end = lines.findIndex((l, i) => i > start && /^\s*-?\s*id:\s*llm-/.test(l) && !/llm-pi-ai/.test(l));
if (end < 0) end = lines.length;

const fromIdx = lines.findIndex((l, i) => i > start && i < end && new RegExp(`^\\s{6}${from}:\\s*$`).test(l));
if (fromIdx < 0) { console.log(`llm-pi-ai 段里没找到 provider "${from}"`); process.exit(2); }
let blockEnd = lines.findIndex((l, i) => i > fromIdx && i < end && /^\s{6}[A-Za-z0-9_.-]+:\s*$/.test(l));
if (blockEnd < 0) blockEnd = end;

const block = lines.slice(fromIdx, blockEnd);
const renamed = [block[0].replace(new RegExp(`^(\\s{6})${from}:`), `$1${name}:`), ...block.slice(1)];

if (lines.some((l) => new RegExp(`^\\s{6}${name}:\\s*$`).test(l))) {
  console.log(`provider "${name}" 已存在，跳过。`);
  process.exit(0);
}

const out = [...lines.slice(0, blockEnd), ...renamed, ...lines.slice(blockEnd)].join("\n");
if (dry) {
  console.log(`--- 将插入 ${renamed.length} 行到第 ${blockEnd + 1} 行前 ---`);
  console.log(renamed.slice(0, 12).join("\n"));
  console.log("...");
  process.exit(0);
}
const bak = `${file}.bak-provider-${Date.now()}`;
fs.writeFileSync(bak, src, "utf8");
fs.writeFileSync(file, out, "utf8");
console.log(`已插入 provider "${name}"（复制自 ${from}，${renamed.length} 行）`);
console.log("备份:", bak);
console.log("baseURL 行:", (renamed.find((l) => /baseURL/.test(l)) || "").trim());
console.log("重启 DSH 生效：dsh --restart 或关掉客户端重开");
