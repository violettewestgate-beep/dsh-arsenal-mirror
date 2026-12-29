// 编码体检：把「PS 5.1 把 UTF-8 当 ANSI 读回来写成乱码」这个坑焊死。
//
// 干三件事：
//   1. 非法 UTF-8 字节 → 报错（解码时丢字节，读出来会带替换符）
//   2. 乱码特征词 → 报错（閹 锛 鈥 鑰 鎻 锟斤拷 杩 鐨 鏂 鏄 鏃 等双字节错位典型串）
//   3. BOM 白名单：只有 install.ps1 / 点我一键*.bat 这类要给 PowerShell 5.1 看的允许带 BOM
//
// 用法：node scripts/check-encoding.mjs [--fix-bom]
//   退出码 1 = 有文件已经被烧，谁改的谁修。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");

const SKIP_DIRS = new Set([".git", "node_modules", "data", ".testhome", "_asar_out", "resources"]);
const TEXT_EXT = new Set([".js", ".mjs", ".cjs", ".json", ".md", ".yml", ".yaml", ".html", ".css", ".txt", ".ps1", ".sh", ".bat", ".jsonl"]);
// PowerShell 5.1 读 UTF-8 中文必须带 BOM，所以 .ps1/.bat 放行；其它扩展名带 BOM 就是事故。
const BOM_ALLOWED_EXT = new Set([".ps1", ".bat"]);
const BOM_ALLOWED_NAME = new Set(["install.ps1", "uninstall.ps1", "ensure-bom.ps1", "点我一键注入.bat", "点我一键卸载.bat"]);

/**
 * 高置信乱码字：只收这种字 —— 正常中文正文里几乎不会出现，但 GBK 解 UTF-8 必然吐出。
 * 用 \u 转义写，免得本文件被自己的规则判成乱码。
 *   閹 鈥 鐨 鎻 鑰 锛 鏄 锢
 */
const MOJIBAKE_CODES = [0x95b9, 0x9225, 0x9428, 0x93bb, 0x9470, 0x951b, 0x93c4, 0x9522];
const MOJIBAKE = MOJIBAKE_CODES.map((c) => String.fromCharCode(c));
const MOJIBAKE_SEQ = ["\u951f\u65a4\u62f7"];  // 锟斤拷
const SELF = "check-encoding.mjs";

function walk(dir, out = []) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name) || e.name.startsWith(".testhome")) continue;
    // 下划线开头的是临时脚本 / 补丁脚本 / 日志，不是项目文件。
    // PowerShell 的 Out-File -Encoding utf8 会写 BOM，被扫进来会误判整个部署失败。
    if (e.isFile() && e.name.startsWith("_")) continue;
      walk(path.join(dir, e.name), out);
    } else if (TEXT_EXT.has(path.extname(e.name).toLowerCase())) {
      out.push(path.join(dir, e.name));
    }
  }
  return out;
}

const fixBom = process.argv.includes("--fix-bom");
const files = walk(ROOT);
const problems = [];
const bomFixed = [];
let scanned = 0;

for (const file of files) {
  const buf = fs.readFileSync(file);
  const rel = path.relative(ROOT, file).split(path.sep).join("/");
  scanned += 1;

  const hasBom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
  const base = path.basename(file);
  const ext = path.extname(file).toLowerCase();
  if (hasBom) {
    if (!BOM_ALLOWED_EXT.has(ext) && !BOM_ALLOWED_NAME.has(base)) {
      if (fixBom) {
        fs.writeFileSync(file, buf.subarray(3));
        bomFixed.push(rel);
      } else {
        problems.push(`${rel}: 多了 BOM（Node 读 package.json 会解析失败）`);
      }
    }
  }

  // 非法 UTF-8：用 TextDecoder 的 fatal 模式判定
  let text = "";
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    problems.push(`${rel}: 不是合法 UTF-8（被 ANSI 读写烧过）`);
    continue;
  }

  const hit = base === SELF
    ? undefined
    : MOJIBAKE.find((m) => text.includes(m)) || MOJIBAKE_SEQ.find((m) => text.includes(m));
  if (hit) {
    const idx = text.indexOf(hit);
    const around = text.slice(Math.max(0, idx - 20), idx + 20).replace(/\s+/g, " ");
    problems.push(`${rel}: 出现乱码「${hit}」→ …${around}…`);
  }
  if (text.includes("\uFFFD")) {
    problems.push(`${rel}: 含替换字符 U+FFFD（解码时丢过字节）`);
  }
}

console.log(`扫描 ${scanned} 个文本文件，目录 ${ROOT}`);
if (bomFixed.length) {
  for (const f of bomFixed) console.log(`  BOM 已剥：${f}`);
}
if (problems.length) {
  console.error(`\n✖ ${problems.length} 个文件编码有问题：`);
  for (const p of problems) console.error("  " + p);
  console.error("\n修法：用 UTF-8 无 BOM 重写（别用 Get-Content/Set-Content 往返）：");
  console.error('  $t=[IO.File]::ReadAllText($p); [IO.File]::WriteAllText($p,$t,(New-Object Text.UTF8Encoding($false)))');
  process.exit(1);
}
console.log("✓ 编码干净：无非法 UTF-8、无乱码特征、BOM 只在白名单里");
