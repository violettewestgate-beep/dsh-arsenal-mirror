#!/usr/bin/env node
// 把项目内置的 AboutSecurity 资源库（Dic / Payload / Vuln / Doc / scripts / assets）
// 同步到 ~/.dsh/aboutsecurity-resources（技能正文里写的那个路径）。
//
//   node scripts/sync-resources.mjs           同步
//   node scripts/sync-resources.mjs --check   只查差异，有差异 exit 2
//   node scripts/sync-resources.mjs --prune   目标里多出来的文件删掉
//   node scripts/sync-resources.mjs --quiet   少说话（部署时用）
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..");
const SRC = path.join(REPO, "resources", "aboutsecurity");
const DST = path.join(os.homedir(), ".dsh", "aboutsecurity-resources");

const argv = process.argv.slice(2);
const check = argv.includes("--check");
const prune = argv.includes("--prune");
const quiet = argv.includes("--quiet");

const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

function walk(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, base, out);
    else out.push(path.relative(base, p));
  }
  return out;
}

if (!fs.existsSync(SRC)) {
  console.error(`资源源目录不存在：${SRC}`);
  process.exit(1);
}

const files = walk(SRC);
const added = [];
const updated = [];
let same = 0;

for (const rel of files) {
  const s = path.join(SRC, rel);
  const d = path.join(DST, rel);
  const sbuf = fs.readFileSync(s);
  if (fs.existsSync(d) && sha(fs.readFileSync(d)) === sha(sbuf)) { same += 1; continue; }
  (fs.existsSync(d) ? updated : added).push(rel);
  if (!check) {
    fs.mkdirSync(path.dirname(d), { recursive: true });
    fs.writeFileSync(d, sbuf);
  }
}

let removed = [];
if (prune) {
  for (const rel of walk(DST)) {
    if (!fs.existsSync(path.join(SRC, rel))) {
      removed.push(rel);
      if (!check) fs.unlinkSync(path.join(DST, rel));
    }
  }
}

const info = JSON.parse(fs.readFileSync(path.join(SRC, "PACKAGE-INFO.json"), "utf8"));
if (!quiet) {
  console.log(`资源库 ${files.length} 文件 / ${(info.bytes / 1048576).toFixed(1)} MB → ${DST}`);
  console.log(`上游 ${info.upstream} · ${info.commitDate}`);
  console.log(`${check ? "[check] " : ""}新增 ${added.length} · 更新 ${updated.length} · 一致 ${same}${prune ? ` · 删除 ${removed.length}` : ""}`);
  if ((added.length || updated.length) && !check) console.log("已写入。");
}
process.exit(check && (added.length || updated.length) ? 2 : 0);
