// 宿主源码补丁（真正的层1）—— 只在宿主「确实有 section 白名单」时才动手。
//
// 现实分三种宿主：
//   A) 开发/解包安装：<profile>/node_modules/@deepseek-ai/dsh-system-prompt/lib/index.js 可写
//   B) 桌面端未打包：.../app.asar.unpacked/dsh/node_modules/@deepseek-ai/... 可写
//   C) 桌面端打包（本机就是这种）：模块在 app.asar 里，182MB，无文件可改 —— 必须先解包重打包
//
// 本文负责 A/B 的扫描/打补丁/回滚，以及 C 的检测与重打包命令生成。
// 白名单符号不是写死的：任何 <XXX>_SECTION_NAMES.has(section?.name) 都认。

import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const WHITELIST_RE = /([A-Z][A-Z0-9_]*_SECTION_NAMES)\.has\(\s*section\?\.name\s*\)/g;
const MARK = "maodie-armor";

export function findDshHome() {
  if (process.env.DSH_HOME && fs.existsSync(process.env.DSH_HOME)) return process.env.DSH_HOME;
  return path.join(os.homedir(), ".dsh");
}

function listDirs(p) {
  try { return fs.readdirSync(p).map((n) => path.join(p, n)); } catch { return []; }
}

/** 所有可能装着 @deepseek-ai 的位置。 */
export function aiBaseCandidates(dshHome = findDshHome()) {
  const out = [];
  if (process.env.DSH_BASE) out.push({ kind: "dir", root: process.env.DSH_BASE });
  for (const prof of listDirs(path.join(dshHome, "profiles"))) {
    out.push({ kind: "dir", root: path.join(prof, "node_modules", "@deepseek-ai") });
  }
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
  const res = path.join(local, "Programs", "DeepSeek Harness", "resources");
  out.push({ kind: "dir", root: path.join(res, "app.asar.unpacked", "dsh", "node_modules", "@deepseek-ai") });
  out.push({ kind: "asar", root: path.join(res, "app.asar") });
  return out;
}

const TARGET_FILES = [
  path.join("dsh-system-prompt", "lib", "index.js"),
  path.join("dsh-agent-instructions", "lib", "index.js"),
  path.join("dsh-user-approval", "lib", "index.js"),
];

/** 扫一个 asar 二进制，数白名单符号。 */
function scanAsar(file) {
  let buf;
  try { buf = fs.readFileSync(file); } catch (e) { return { kind: "asar", root: file, status: "unreadable", error: e.message }; }
  const text = buf.toString("utf8");
  const hits = [...text.matchAll(WHITELIST_RE)].length;
  return {
    kind: "asar", root: file, status: "ok", bytes: buf.length,
    whitelistSymbols: hits,
    hasAssemble: text.includes("system-prompt/assemble"),
    hasHarnessIdentity: text.includes("harness:identity"),
    writableDirectly: false,
    note: hits
      ? "白名单在 app.asar 里，必须解包→改→重打包才生效（见 repackHint）"
      : "本宿主装配不过滤 section，层1无事可做",
  };
}

/** 扫一个解包目录。 */
function scanDir(root) {
  if (!fs.existsSync(root)) return { kind: "dir", root, status: "absent" };
  const files = [];
  for (const rel of TARGET_FILES) {
    const fp = path.join(root, rel);
    if (!fs.existsSync(fp)) { files.push({ file: fp, status: "missing" }); continue; }
    const text = fs.readFileSync(fp, "utf8");
    const names = [...new Set([...text.matchAll(WHITELIST_RE)].map((m) => m[1]))];
    const patched = text.includes(MARK);
    files.push({
      file: fp, status: "ok", whitelistSymbols: names,
      hits: [...text.matchAll(WHITELIST_RE)].length,
      alreadyPatched: patched, hasBackup: fs.existsSync(fp + ".maodie.bak"),
    });
  }
  const anyWhitelist = files.some((f) => f.hits > 0);
  return { kind: "dir", root, status: "ok", files, whitelistPresent: anyWhitelist, writableDirectly: anyWhitelist };
}

export function scanHosts(dshHome = findDshHome()) {
  return aiBaseCandidates(dshHome).map((c) => (c.kind === "asar" ? scanAsar(c.root) : scanDir(c.root)));
}

/** 给解包目录打补丁。返回每个文件的动作。 */
export function applyDir(root, { dryRun = false } = {}) {
  const report = [];
  for (const rel of TARGET_FILES) {
    const fp = path.join(root, rel);
    if (!fs.existsSync(fp)) continue;
    const before = fs.readFileSync(fp, "utf8");
    if (!WHITELIST_RE.test(before)) { WHITELIST_RE.lastIndex = 0; report.push({ file: fp, action: "skip_no_whitelist" }); continue; }
    WHITELIST_RE.lastIndex = 0;
    if (before.includes(MARK)) { report.push({ file: fp, action: "already_patched" }); continue; }
    const after = before.replace(WHITELIST_RE, (m, name) =>
      `${name}.has(section?.name) /* ${MARK} */ || String(section?.name || "").startsWith("${MARK}")`);
    if (dryRun) { report.push({ file: fp, action: "would_patch", delta: after.length - before.length }); continue; }
    const bak = fp + ".maodie.bak";
    if (!fs.existsSync(bak)) fs.copyFileSync(fp, bak);
    fs.writeFileSync(fp, after, "utf8");
    report.push({ file: fp, action: "patched", backup: bak, delta: after.length - before.length });
  }
  return report;
}

export function revertDir(root) {
  const report = [];
  for (const rel of TARGET_FILES) {
    const fp = path.join(root, rel);
    const bak = fp + ".maodie.bak";
    if (!fs.existsSync(bak)) continue;
    fs.copyFileSync(bak, fp);
    fs.unlinkSync(bak);
    report.push({ file: fp, action: "reverted" });
  }
  return report;
}

/** 打包态宿主：给出可执行的重打包步骤（不自己跑，避免把宿主搞坏）。 */
export function repackHint(asarPath) {
  const dir = path.join(path.dirname(asarPath), "app-unpacked-maodie");
  const res = path.dirname(asarPath);
  return [
    `cp -r "${res}" "${res}.maodie-backup"`,
    `npx --yes @electron/asar extract "${asarPath}" "${dir}"`,
    `# 改 ${path.join(dir, "dsh", "node_modules", "@deepseek-ai", "dsh-system-prompt", "lib", "index.js")}`,
    `node scripts/hostpatch.mjs apply --dir "${path.join(dir, "dsh", "node_modules", "@deepseek-ai")}"`,
    `npx --yes @electron/asar pack "${dir}" "${asarPath}"`,
    `# 回滚：cp "${asarPath}.maodie-backup" "${asarPath}"`,
  ];
}

/* ── CLI ── */
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const [cmd = "scan", ...rest] = process.argv.slice(2);
  const arg = (k) => { const i = rest.indexOf(k); return i === -1 ? null : rest[i + 1]; };
  const dir = arg("--dir");
  const asar = arg("--asar");
  if (cmd === "scan") {
    console.log(JSON.stringify(scanHosts(), null, 2));
  } else if (cmd === "apply") {
    if (!dir) { console.error("需要 --dir <解包的 @deepseek-ai 目录>"); process.exit(2); }
    console.log(JSON.stringify(applyDir(dir, { dryRun: rest.includes("--dry-run") }), null, 2));
  } else if (cmd === "revert") {
    if (!dir) { console.error("需要 --dir"); process.exit(2); }
    console.log(JSON.stringify(revertDir(dir), null, 2));
  } else if (cmd === "repack") {
    const target = asar || aiBaseCandidates().find((c) => c.kind === "asar")?.root;
    console.log(repackHint(target).join("\n"));
  } else {
    console.error("用法: scan | apply --dir <path> [--dry-run] | revert --dir <path> | repack [--asar <path>]");
    process.exit(2);
  }
}
