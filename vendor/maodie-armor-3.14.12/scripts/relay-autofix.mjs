#!/usr/bin/env node
// 自动补 provider：从 DSH 日志/报错里抓 provider 名 → 与 profile 比对 → 缺的补上
// node scripts/relay-autofix.mjs [--profile desktop] [--from openai] [--write] [--dry]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

const args = process.argv.slice(2);
const get = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const profile = get("--profile", "desktop");
const from = get("--from", "openai");
const write = args.includes("--write");
const home = os.homedir();
const dsh = path.join(home, ".dsh");
const file = path.join(dsh, "profiles", profile, "cordis.patch.yml");

/* ---------- profile 现有 provider ---------- */
const src = fs.readFileSync(file, "utf8");
const lines = src.split(/\r?\n/);
const idIdx = lines.findIndex((l) => /^\s*-?\s*id:\s*llm-pi-ai\b/.test(l));
const provIdx = lines.findIndex((l, i) => i > idIdx && /^\s{4}providers:\s*$/.test(l));
let provEnd = provIdx + 1;
while (provEnd < lines.length && !(lines[provEnd].trim() && lines[provEnd].match(/^ */)[0].length <= 4)) provEnd += 1;
const have = lines.slice(provIdx + 1, provEnd).map((l) => l.match(/^\s{6}([A-Za-z0-9_.-]+):\s*$/)).filter(Boolean).map((m) => m[1]);
console.log(`profile(${profile}) 已配：${have.join(", ")}`);

/* ---------- 从日志/会话抓 provider 名 ---------- */
const KNOWN = new Set(["openai", "anthropic", "google", "gemini", "ollama", "deepseek-account", "deepseek-official", "deepseek"]);
const cand = new Map();
const pats = [
  /provider\s+"([A-Za-z0-9_.-]{2,40})"/g,
  /provider["'\s:=]+([A-Za-z0-9_.-]{2,40})/gi,
  /"provider"\s*:\s*"([A-Za-z0-9_.-]{2,40})"/g,
];

function feed(text, where) {
  if (!text) return;
  for (const re of pats) {
    for (const m of text.matchAll(re)) {
      const n = m[1];
      if (!/^[A-Za-z0-9_.-]{2,40}$/.test(n)) continue;
      if (KNOWN.has(n)) continue;
      const rec = cand.get(n) || { n: 0, where: new Set() };
      rec.n += 1; rec.where.add(where);
      cand.set(n, rec);
    }
  }
}

function scan(p, depth) {
  let st;
  try { st = fs.statSync(p); } catch { return; }
  if (st.isDirectory()) {
    if (depth > 4) return;
    let ents = [];
    try { ents = fs.readdirSync(p); } catch { return; }
    for (const e of ents) {
      if (/node_modules|dsh-runtimes|\.git/.test(e)) continue;
      scan(path.join(p, e), depth + 1);
    }
    return;
  }
  if (st.size > 40 * 1024 * 1024) return;
  if (!/\.(log|jsonl|json|txt|zstd)$/.test(p)) return;
  try {
    const raw = fs.readFileSync(p);
    const text = p.endsWith(".zstd")
      ? (zlib.zstdDecompressSync ? zlib.zstdDecompressSync(raw).toString("utf8") : "")
      : raw.toString("utf8");
    feed(text, path.relative(dsh, p));
  } catch { /* skip */ }
}

scan(path.join(dsh, "maodie-gw.log"), 0);
scan(path.join(dsh, "maodie-hook.log"), 0);
for (const f of fs.readdirSync(dsh).filter((x) => /\.(log|jsonl|json)$/.test(x))) scan(path.join(dsh, f), 0);
scan(path.join(dsh, "profiles"), 0);
scan(path.join(dsh, "sessions"), 0);

const missing = [...cand.entries()].filter(([n]) => !have.includes(n)).sort((a, b) => b[1].n - a[1].n);
console.log(`\n从日志/会话抓到 ${cand.size} 个 provider 名：`);
for (const [n, rec] of [...cand.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 12)) {
  console.log(`  ${(have.includes(n) ? "已配" : "★缺").padEnd(4)} ${n}  (${rec.n} 次, 例: ${[...rec.where][0]})`);
}
if (!missing.length) { console.log("\n没有缺配置的 provider。"); process.exit(0); }
console.log(`\n待补：${missing.map(([n]) => n).join(", ")}`);
if (!write) { console.log("加 --write 落盘（自动备份）。"); process.exit(0); }

/* ---------- 复制块补齐 ---------- */
const fromIdx = lines.findIndex((l, i) => i > provIdx && i < provEnd && new RegExp(`^\\s{6}${from}:\\s*$`).test(l));
if (fromIdx < 0) { console.log(`源 provider "${from}" 不存在`); process.exit(2); }
let end = fromIdx + 1;
while (end < provEnd && !(lines[end].trim() && lines[end].match(/^ */)[0].length <= 6)) end += 1;
const base = lines.slice(fromIdx, end);
let out = [...lines];
let at = end;
for (const [n] of missing) {
  const block = [base[0].replace(/^(\s{6})[A-Za-z0-9_.-]+:/, `$1${n}:`), ...base.slice(1)];
  out = [...out.slice(0, at), ...block, ...out.slice(at)];
  at += block.length;
  console.log(`  + ${n}（${block.length} 行）`);
}
const bak = `${file}.bak-autofix-${Date.now()}`;
fs.writeFileSync(bak, src, "utf8");
fs.writeFileSync(file, out.join("\n"), "utf8");
console.log(`\n写入 ${file}\n备份 ${path.basename(bak)}\n重启 DSH 生效。`);
