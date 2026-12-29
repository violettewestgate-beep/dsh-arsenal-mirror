// DSH 安装位置解析：不假设装在 %LOCALAPPDATA%\Programs\DeepSeek Harness
//
//   import { locate } from "../lib/dsh-locate.mjs";
//   locate() → { installDir, exe, appAsar, node, source }
//
//   node scripts/dsh-locate.mjs           人类可读
//   node scripts/dsh-locate.mjs --json    机器可读
//   node scripts/dsh-locate.mjs --exe    只打印 DeepSeek Harness.exe 路径
//   node scripts/dsh-locate.mjs --asar    只打印 app.asar 路径
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..");
const EXE_NAMES = ["DeepSeek Harness.exe", "DeepSeek-Harness.exe", "deepseek-harness.exe", "dsh.exe"];

const isWin = process.platform === "win32";
const env = process.env;

function exeOf(dir) {
  for (const n of EXE_NAMES) {
    const p = path.join(dir, n);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function asarOf(dir) {
  const p = path.join(dir, "resources", "app.asar");
  return fs.existsSync(p) ? p : null;
}

/** 一个目录像不像 DSH 安装根：有 exe 或 resources/app.asar */
function looksLikeDsh(dir) {
  if (!fs.existsSync(dir)) return null;
  const exe = exeOf(dir);
  const asar = asarOf(dir);
  if (!exe && !asar) return null;
  return { installDir: dir, exe, appAsar: asar };
}

function children(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(dir, e.name));
  } catch {
    return [];
  }
}

/** Windows 卸载表里读 InstallLocation（覆盖 D 盘 / 自定义目录安装） */
function fromRegistry() {
  if (!isWin) return [];
  const out = [];
  const roots = [
    "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
    "HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
    "HKLM\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
  ];
  for (const root of roots) {
    let text = "";
    try {
      text = execFileSync("reg", ["query", root, "/s", "/f", "DeepSeek", "/d"], { encoding: "utf8", timeout: 8000, windowsHide: true });
    } catch {
      continue;
    }
    for (const m of text.matchAll(/(InstallLocation|DisplayIcon)\s+REG_(?:EXPAND_)?SZ\s+(.+)/gi)) {
      let v = m[2].trim().replace(/^"|"$/g, "");
      if (/\.exe$/i.test(v)) v = path.dirname(v);
      v = v.replace(/,0$/, "");
      if (v && fs.existsSync(v)) out.push(v);
    }
  }
  return out;
}

/** 正在运行的 DSH 进程 exe 路径（最可信：用户此刻就在用） */
function fromRunningProcess() {
  if (!isWin) return [];
  try {
    const text = execFileSync("powershell", ["-NoProfile", "-Command",
      "Get-Process | Where-Object { $_.ProcessName -like '*eepSeek*' -or $_.ProcessName -like 'dsh*' } | Select-Object -ExpandProperty Path -Unique"],
      { encoding: "utf8", timeout: 8000, windowsHide: true });
    return text.split(/\r?\n/).map((s) => s.trim()).filter((s) => s.toLowerCase().endsWith(".exe") && fs.existsSync(s)).map((p) => path.dirname(p));
  } catch {
    return [];
  }
}

function candidateDirs() {
  const list = [];
  const push = (d) => { if (d) list.push(d); };

  for (const k of ["DSH_INSTALL_DIR", "DSH_INSTALL", "DSH_CHECKOUT", "DSH_APP_DIR"]) push(env[k]);
  if (env.DSH_RESOURCES) push(path.dirname(env.DSH_RESOURCES));

  push(HERE && REPO);
  const home = os.homedir();
  push(path.join(home, "AppData", "Local", "Programs"));
  push(path.join(home, "AppData", "Local"));
  push(path.join(home, "AppData", "Roaming"));
  push(path.join(home, "scoop", "apps"));
  for (const k of ["LOCALAPPDATA", "APPDATA", "ProgramFiles", "ProgramFiles(x86)", "ProgramW6432"]) push(env[k]);

  // 盘符根下常见目录（D:\DeepSeek Harness / D:\Programs\...）
  if (isWin) {
    for (const letter of "CDEFG") {
      push(`${letter}:\\`);
      push(`${letter}:\\Programs`);
      push(`${letter}:\\Apps`);
      push(`${letter}:\\Software`);
    }
  }
  return [...new Set(list.filter(Boolean))];
}

export function locate() {
  const tried = [];

  // 1) 显式给出安装根（含 resources 也认）
  for (const dir of candidateDirs().slice(0, 7)) {
    if (!dir) continue;
    tried.push(dir);
    if (path.basename(dir) === "resources") {
      const root = path.dirname(dir);
      const hit = looksLikeDsh(root);
      if (hit) return { ...hit, node: null, source: "env" };
    }
    const hit = looksLikeDsh(dir);
    if (hit) return { ...hit, node: null, source: "env" };
    for (const sub of children(dir).slice(0, 200)) {
      const h2 = looksLikeDsh(sub);
      if (h2) return { ...h2, node: null, source: "env-scan" };
    }
  }

  // 2) 运行中的进程
  for (const dir of fromRunningProcess()) {
    const hit = looksLikeDsh(dir);
    if (hit) return { ...hit, node: null, source: "process" };
  }

  // 3) 注册表卸载项
  for (const dir of fromRegistry()) {
    const hit = looksLikeDsh(dir);
    if (hit) return { ...hit, node: null, source: "registry" };
  }

  // 4) 常见安装根扫描（一层 / 两层）
  for (const dir of candidateDirs()) {
    if (!fs.existsSync(dir)) continue;
    const hit = looksLikeDsh(dir);
    if (hit) return { ...hit, node: null, source: "scan" };
    for (const sub of children(dir)) {
      const h2 = looksLikeDsh(sub);
      if (h2) return { ...h2, node: null, source: "scan" };
      if (path.basename(sub) === "Programs" || path.basename(sub) === "apps") {
        for (const sub2 of children(sub)) {
          const h3 = looksLikeDsh(sub2);
          if (h3) return { ...h3, node: null, source: "scan-deep" };
        }
      }
    }
  }

  return { installDir: null, exe: null, appAsar: null, node: null, source: "not-found", tried };
}

/** node.exe：先 PATH，再 DSH 自带 runtime，最后安装目录旁 */
export function locateNode(loc = locate()) {
  if (loc.node) return loc.node;
  const cands = [];
  const envNode = env.DSH_NODE || env.NODE_BINARY;
  if (envNode) cands.push(envNode);
  const home = os.homedir();
  const dshHome = env.DSH_HOME || path.join(home, ".dsh");
  for (const rel of [
    ["dsh-runtimes", "dsh-primary-runtime", "dependencies", "node", "bin", "node.exe"],
    ["dsh-runtimes", "dsh-primary-runtime", "dependencies", "node", "node.exe"],
    ["runtime", "node", "node.exe"],
  ]) cands.push(path.join(dshHome, ...rel));
  if (loc.installDir) {
    for (const rel of [["resources", "app.asar", "dsh", "node.exe"], ["node.exe"], ["resources", "node.exe"]]) cands.push(path.join(loc.installDir, ...rel));
  }
  for (const c of cands) if (c && fs.existsSync(c)) return c;
  try {
    const which = execFileSync(isWin ? "where" : "which", ["node"], { encoding: "utf8", timeout: 4000, windowsHide: true });
    const first = which.split(/\r?\n/).map((s) => s.trim()).find(Boolean);
    if (first && fs.existsSync(first)) return first;
  } catch { /* PATH 里没有就算了 */ }
  return null;
}

const argv = process.argv.slice(2);
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const loc = locate();
  loc.node = locateNode(loc);
  if (argv.includes("--json") || argv.includes("--check")) console.log(JSON.stringify(loc, null, 2));
  else if (argv.includes("--exe")) console.log(loc.exe || "");
  else if (argv.includes("--asar")) console.log(loc.appAsar || "");
  else if (argv.includes("--install")) console.log(loc.installDir || "");
  else if (argv.includes("--node")) console.log(loc.node || "");
  else {
    console.log(`安装目录：${loc.installDir || "(没找到)"}  [${loc.source}]`);
    console.log(`主程序：  ${loc.exe || "-"}`);
    console.log(`app.asar：${loc.appAsar || "-"}`);
    console.log(`node：    ${loc.node || "-"}`);
    if (!loc.installDir) console.log("用 DSH_INSTALL_DIR=<安装根目录> 指一下，或确认 DeepSeek Harness 已装过并启动过一次。");
  }
  process.exit(loc.installDir ? 0 : 2);
}
