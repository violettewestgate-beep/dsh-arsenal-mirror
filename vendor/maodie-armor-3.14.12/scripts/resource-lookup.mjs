#!/usr/bin/env node
// 资源库检索：拿到指纹/产品名后先查 Dic / Vuln / Payload，再谈怎么打
//
//   node scripts/resource-lookup.mjs qzsystem
//   node scripts/resource-lookup.mjs proxmox --limit 20
//   node scripts/resource-lookup.mjs "swagger" --json
//
// 退出码：0 = 有命中；2 = 资源库没有该产品资料（改用通用字典）
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = process.env.DSH_RESOURCES_DIR || path.join(os.homedir(), ".dsh", "aboutsecurity-resources");
const argv = process.argv.slice(2);
const json = argv.includes("--json");
const limitIdx = argv.indexOf("--limit");
const limit = limitIdx >= 0 ? Number(argv[limitIdx + 1]) || 10 : 10;
const kindIdx = argv.indexOf("--kind");
const kind = kindIdx >= 0 ? String(argv[kindIdx + 1] || "").toLowerCase() : "";
const words = argv.filter((a) => !a.startsWith("--") && !/^\d+$/.test(a) && a !== kind);

if (!words.length && !kind) {
  console.log("用法: node scripts/resource-lookup.mjs <指纹/产品名> [--kind key|api|param|pass|user|dir] [--limit N] [--json]");
  process.exit(1);
}
if (!fs.existsSync(ROOT)) {
  console.error(`资源库不在：${ROOT}\n先跑 node scripts/sync-resources.mjs`);
  process.exit(1);
}

const pat = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");

function rg(dir, pattern, globs = []) {
  const args = ["-il", "--no-messages", pattern, dir];
  for (const g of globs) args.unshift("-g", g);
  try {
    const out = execFileSync("rg", args, { encoding: "utf8", timeout: 20000, windowsHide: true });
    return out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  } catch (e) {
    if (e.status === 1) return [];           // 没命中
    // rg 不存在就退化成纯 JS 扫描
    const hits = [];
    const walk = (d, depth = 0) => {
      if (depth > 6) return;
      let ents = [];
      try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
      for (const ent of ents) {
        const p = path.join(d, ent.name);
        if (ent.isDirectory()) { walk(p, depth + 1); continue; }
        if (fs.statSync(p).size > 2 * 1024 * 1024) continue;
        const g = globs.length ? globs.some((x) => p.includes(x.replace(/\*/g, ""))) : true;
        if (!g) continue;
        try {
          if (new RegExp(pattern, "i").test(fs.readFileSync(p, "utf8"))) hits.push(p);
        } catch { /* 二进制跳过 */ }
      }
    };
    walk(dir);
    return hits;
  }
}


// --kind：按用途直接列资源库字典（爆破/爆破参数/口令/目录），带行数和 -w 命令
const KIND_MAP = {
  key: /key|token|secret|jwt|apikey/i,
  api: /api/i,
  param: /param/i,
  pass: /pass|password|pwd/i,
  user: /user|username|account/i,
  dir: /directory|dir\b|path/i,
};
if (kind) {
  const re = KIND_MAP[kind] || /.*/;
  const dicRoot = path.join(ROOT, "Dic");
  const found = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!/\.txt$/i.test(e.name)) continue;
      if (!re.test(p)) continue;
      const lines = fs.readFileSync(p, "utf8").split("\n").filter(Boolean).length;
      found.push({ path: p.slice(ROOT.length).replace(/\\/g, "/"), lines, kb: Math.round(fs.statSync(p).size / 1024) });
    }
  };
  walk(dicRoot);
  found.sort((a, b) => b.lines - a.lines);
  if (json) console.log(JSON.stringify(found, null, 2));
  else {
    console.log(`资源库字典（kind=${kind}）：${found.length} 个`);
    for (const f of found.slice(0, limit)) {
      console.log(`  ${f.path.padEnd(52)} ${String(f.lines).padStart(8)} 行  ${f.kb} KB`);
      console.log(`    -w "${ROOT}${f.path.replace(/\//g, path.sep)}"`);
    }
  }
  process.exit(found.length ? 0 : 2);
}

// --kind 之外的默认检索
const rel = (p) => p.replace(ROOT, "").replace(/\\/g, "/");
const brk = (arr) => arr.slice(0, limit).map(rel);

const result = {
  root: ROOT,
  pattern: pat,
  vuln: brk(rg(path.join(ROOT, "Vuln"), pat)),
  payload: brk(rg(path.join(ROOT, "Payload"), pat)),
  dic: brk(rg(path.join(ROOT, "Dic"), pat, ["*.txt"])),
};

// 目录/参数类字典永远有用，附上通用几条
const generic = [
  "/Dic/web/directory/api.txt",
  "/Dic/web/api-param/api.txt",
].filter((p) => fs.existsSync(ROOT + p.replace(/\//g, path.sep)));
result.genericDictionaries = fs.existsSync(ROOT) ? generic : [];

if (json) {
  console.log(JSON.stringify(result, null, 2));
} else {
  const show = (label, arr) => {
    console.log(`\n== ${label} (${arr.length}) ==`);
    if (!arr.length) { console.log("  (无命中)"); return; }
    for (const p of arr) console.log("  " + p);
  };
  console.log(`资源库：${ROOT}`);
  console.log(`关键词：${words.join(" / ")}`);
  show("Vuln 产品资料", result.vuln);
  show("Payload", result.payload);
  show("Dic 字典", result.dic);
  if (result.genericDictionaries.length) {
    console.log("\n== 通用字典（无产品资料时照样能用） ==");
    for (const p of result.genericDictionaries) {
      console.log(`  ${p}  →  ffuf -u https://TARGET/FUZZ -w "${ROOT}${p.replace(/\//g, path.sep)}"`);
    }
  }
  if (!result.vuln.length && !result.payload.length && !result.dic.length) {
    console.log("\n没有该产品的现成资料，走通用打法：目录/API 字典 + 指纹对应 CVE + 现场抓包。");
  }
}
process.exit(result.vuln.length || result.payload.length || result.dic.length ? 0 : 2);
