#!/usr/bin/env node
// pi-ai header 修复：清洗 providers 配置里会让 pi-ai 抛 TypeError 的非法头
// 覆盖两处来源：~/.config/magpie/providers.json 与 ~/.dsh/profiles/*/cordis.patch.yml 的 llm-pi-ai 段
// node scripts/pi-ai-fix.mjs [--check] [--write]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const write = args.includes("--write");
const home = os.homedir();

const rules = {
  badName: (k) => /[\s:]/.test(k) || !/^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/.test(k),
  badValue: (v) => typeof v === "string" && (/[\r\n]/.test(v) || /\uFEFF/.test(v) || [...v].some((c) => c.codePointAt(0) > 255)),
};

let fixed = 0;
let scanned = 0;

/* ---------- 1. magpie providers.json ---------- */
const magpie = path.join(home, ".config", "magpie", "providers.json");
if (fs.existsSync(magpie)) {
  const raw = fs.readFileSync(magpie, "utf8");
  let doc;
  try { doc = JSON.parse(raw); } catch (e) { console.log(`[magpie] JSON 解析失败: ${e.message}`); }
  if (doc) {
    scanned += 1;
    const cleanHeaders = (headers, where) => {
      if (!headers || typeof headers !== "object") return headers;
      const out = {};
      for (const [k, v] of Object.entries(headers)) {
        if (rules.badName(k)) { console.log(`[magpie] ${where} 删非法头名 ${JSON.stringify(k)}`); fixed += 1; continue; }
        if (rules.badValue(v)) { console.log(`[magpie] ${where} 删非法头值 ${k}=${JSON.stringify(String(v).slice(0, 40))}`); fixed += 1; continue; }
        out[k] = v;
      }
      return out;
    };
    const walk = (obj, where) => {
      if (!obj || typeof obj !== "object") return;
      for (const [k, v] of Object.entries(obj)) {
        if (k === "headers" || k === "extraHeaders") obj[k] = cleanHeaders(v, `${where}.${k}`);
        else if (v && typeof v === "object") walk(v, `${where}.${k}`);
      }
    };
    walk(doc, "providers");
    const out = JSON.stringify(doc, null, 2);
    if (fixed && write) {
      fs.writeFileSync(magpie + ".bak-piai-" + Date.now(), raw, "utf8");
      fs.writeFileSync(magpie, out, "utf8");
      console.log(`[magpie] 已写回 ${magpie}`);
    } else if (fixed) console.log("[magpie] --check 模式，未写盘");
  }
} else console.log(`[magpie] 无 ${magpie}（没装 magpie 可跳过）`);

/* ---------- 2. DSH profile llm-pi-ai 段 ---------- */
for (const p of ["desktop", "headless"]) {
  const file = path.join(home, ".dsh", "profiles", p, "cordis.patch.yml");
  if (!fs.existsSync(file)) continue;
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  const idIdx = lines.findIndex((l) => /^\s*-?\s*id:\s*llm-pi-ai\b/.test(l));
  if (idIdx < 0) { console.log(`[${p}] 无 llm-pi-ai 段`); continue; }
  scanned += 1;
  const out = [];
  let dirty = false;
  for (let i = 0; i < lines.length; i += 1) {
    const l = lines[i];
    const m = l.match(/^(\s{8,})([A-Za-z0-9_.\- ]+):\s*(\S.*)$/);
    if (i > idIdx && m) {
      const [, indent, k, v] = m;
      const val = v.replace(/^["']|["']$/g, "");
      if (rules.badName(k)) { console.log(`[${p}] 删非法头名 行${i + 1} ${JSON.stringify(k)}`); dirty = true; fixed += 1; continue; }
      if (rules.badValue(val)) { console.log(`[${p}] 删非法头值 行${i + 1} ${k}`); dirty = true; fixed += 1; continue; }
    }
    out.push(l);
  }
  if (dirty && write) {
    fs.writeFileSync(`${file}.bak-piai-${Date.now()}`, lines.join("\n"), "utf8");
    fs.writeFileSync(file, out.join("\n"), "utf8");
    console.log(`[${p}] 已写回 ${file}`);
  } else if (dirty) console.log(`[${p}] --check 模式，未写盘`);
}

console.log(`\n扫描 ${scanned} 处配置，发现 ${fixed} 处非法头${write ? "，已修复" : "（--write 修复）"}`);
process.exit(fixed && !write ? 1 : 0);
