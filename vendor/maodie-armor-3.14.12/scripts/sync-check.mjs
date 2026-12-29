// 工作区临时脚本 vs 项目 scripts/ 的漂移检查
// node scripts/sync-check.mjs [监视目录...] [--recursive] [--json]
// 退出码：0 全部已收录；2 有待收录或已分叉
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..");
const SCRIPTS = path.join(REPO, "scripts");

const argv = process.argv.slice(2);
const json = argv.includes("--json");
const recursive = argv.includes("--recursive");
const dirs = argv.filter((a) => !a.startsWith("--"));
const watch = dirs.length ? dirs : ["D:\\mc"];
const EXTS = new Set([".mjs", ".js", ".py", ".ps1", ".sh"]);

// 实验/一次性：下划线打头、patch/tmp/scratch/bump/fix/adopt 等前缀、名字带 probe/demo/scratch
const ONESHOT = /^(?:[_-]|patch[-_]|tmp[-_]|scratch[-_]|bump|fix[-_]|adopt[-_]|migrate[-_]|setup[-_])|probe|demo|scratch/i;

const norm = (b) => String(b).replace(/\r\n/g, "\n").replace(/\s+$/gm, "").trim();
const hash = (b) => crypto.createHash("sha256").update(norm(b)).digest("hex");

function walk(dir, out) {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (recursive) walk(p, out); continue; }
    if (EXTS.has(path.extname(e.name))) out.push(p);
  }
  return out;
}

const ignoreFile = path.join(SCRIPTS, ".syncignore");
const ignore = fs.existsSync(ignoreFile)
  ? fs.readFileSync(ignoreFile, "utf8").split("\n").map((l) => l.split("#")[0].trim()).filter(Boolean)
  : [];
const isIgnored = (name) => ignore.some((g) => {
  if (!g.includes("*")) return g.toLowerCase() === name.toLowerCase();
  const re = new RegExp("^" + g.split("*").map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$", "i");
  return re.test(name);
});

const repoFiles = fs.readdirSync(SCRIPTS).filter((f) => EXTS.has(path.extname(f)));
const repoNames = new Set(repoFiles);
const repoHashes = new Map();
for (const f of repoFiles) repoHashes.set(hash(fs.readFileSync(path.join(SCRIPTS, f))), f);

const rows = [];
for (const dir of watch) {
  for (const f of walk(dir, [])) {
    const name = path.basename(f);
    const h = hash(fs.readFileSync(f));
    const twin = repoHashes.get(h);
    let status;
    if (twin) status = twin === name ? "已收录" : `已收录(异名 ${twin})`;
    else if (repoNames.has(name)) status = "已分叉";
    else if (isIgnored(name)) status = "已忽略";
    else if (ONESHOT.test(name)) status = "实验/一次性";
    else status = "待收录";
    rows.push({ file: f, name, status });
  }
}

const pending = rows.filter((r) => r.status === "待收录");
const drift = rows.filter((r) => r.status === "已分叉");

if (json) {
  console.log(JSON.stringify({ repo: REPO, rows, pending: pending.length, drift: drift.length }, null, 2));
} else {
  console.log(`项目 scripts/：${repoFiles.length} 个 · 监视：${watch.join(", ")}`);
  for (const r of rows) console.log(`  [${r.status}] ${r.file}`);
  console.log(`\n待收录 ${pending.length} 个 · 已分叉 ${drift.length} 个`);
  if (pending.length) console.log("收法：node scripts/adopt.mjs <文件> [--name 新名字]");
  if (drift.length) console.log("分叉的先看 diff，别直接覆盖项目版");
}
process.exit(pending.length || drift.length ? 2 : 0);
