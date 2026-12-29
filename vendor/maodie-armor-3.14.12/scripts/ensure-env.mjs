// 环境自检 + 自动补：一键注入在「Node 太老 / 缺工具链 / 缺网络出口」时自己把缺口填上。
//
// 干四件事：
//   1. Node 版本闸门（node:sqlite 要 22.5+）—— 太老就报明确出口码，交给 BAT 去下 Node
//   2. node:sqlite 真加载一次，确认不是个空壳
//   3. 工具链自检（ffuf/httpx/nuclei/subfinder/sqlmap/nmap），缺的自动装
//   4. GitHub 出口探测（直连 / gh-proxy / ghproxy），装工具要用
//
// 用法：
//   node scripts/ensure-env.mjs                # 自检 + 自动装缺的工具
//   node scripts/ensure-env.mjs --check        # 只自检，不动手
//   node scripts/ensure-env.mjs --no-tools     # 跳过工具链
//   node scripts/ensure-env.mjs --json
//
// 退出码：0 齐活 / 1 有缺口但不致命 / 2 Node 版本不达标（BAT 要下 Node）

import { execFileSync } from "node:child_process";
import httpsMod from "node:https";
import httpMod from "node:http";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { platform } from "node:os";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const args = process.argv.slice(2);
const DRY = args.includes("--check");
const NO_TOOLS = args.includes("--no-tools") || process.env.MAODIE_NO_AUTO_TOOLS === "1";
const JSON_OUT = args.includes("--json");
const IS_WIN = platform() === "win32";

const MIN_NODE = [22, 5, 0];
const WANT_TOOLS = ["ffuf", "httpx", "nuclei", "subfinder", "sqlmap", "nmap"];
/** 这几个能静默下载安装。nmap 要 UAC（winget/官方安装包），只提示不动手。 */
const AUTO_INSTALL = ["ffuf", "httpx", "nuclei", "subfinder", "sqlmap"];

const say = (m) => { if (!JSON_OUT) console.log(m); };

/* ── 1. Node 版本 ── */
function nodeVersionOk() {
  const v = process.versions.node.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if ((v[i] || 0) > (MIN_NODE[i] || 0)) return true;
    if ((v[i] || 0) < (MIN_NODE[i] || 0)) return false;
  }
  return true;
}

/* ── 2. node:sqlite 实加载 ── */
async function sqliteOk() {
  try {
    const m = await import("node:sqlite");
    return typeof m.DatabaseSync === "function";
  } catch {
    return false;
  }
}

/* ── 3. 工具链 ── */
async function toolsStatus() {
  try {
    const { detectTools } = await import("../lib/exec.js");
    const d = await detectTools({ only: WANT_TOOLS, timeoutMs: 5000 });
    return {
      available: d.available.map((t) => ({ name: t.name, version: t.version })),
      missing: d.missing,
    };
  } catch (e) {
    return { available: [], missing: WANT_TOOLS, error: String(e?.message || e) };
  }
}

function installTools(list) {
  const ps1 = path.join(ROOT, "scripts", "install-toolchain.ps1");
  if (!fs.existsSync(ps1)) return { ok: false, error: "缺 scripts/install-toolchain.ps1" };
  if (DRY) return { ok: true, skipped: true };
  try {
    const out = execFileSync(
      IS_WIN ? "powershell" : "pwsh",
      ["-ExecutionPolicy", "Bypass", "-NoProfile", "-File", ps1, "-Only", list.join(",")],
      { cwd: ROOT, encoding: "utf8", timeout: 15 * 60 * 1000, stdio: ["ignore", "pipe", "pipe"] },
    );
    return { ok: true, tail: String(out).trim().split(/\r?\n/).slice(-8).join("\n") };
  } catch (e) {
    return { ok: false, error: String(e?.message || e), tail: String(e?.stdout || "").split(/\r?\n/).slice(-8).join("\n") };
  }
}

/* ── 4. GitHub 出口 ──
   用 https.request 而不是 fetch：undici 的 AbortController 在进程退出时会撞
   libuv 的 UV_HANDLE_CLOSING 断言（实测直接 0xC0000409）。自己管 socket 干净。 */
function headOnce(url, timeoutMs = 6000) {
  return new Promise((resolve) => {
    let u;
    try { u = new URL(url); } catch { resolve(0); return; }
    const mod = u.protocol === "https:" ? httpsMod : httpMod;
    let req;
    try {
      req = mod.request({ hostname: u.hostname, port: u.port || undefined, path: u.pathname + u.search, method: "HEAD", timeout: timeoutMs }, (res) => {
        res.resume();
        res.on("end", () => resolve(res.statusCode || 0));
        res.on("error", () => resolve(0));
      });
    } catch { resolve(0); return; }
    req.on("timeout", () => { try { req.destroy(); } catch { /* ignore */ } resolve(0); });
    req.on("error", () => resolve(0));
    req.end();
  });
}

async function githubReach() {
  const mirrors = ["", "https://gh-proxy.com/", "https://mirror.ghproxy.com/"];
  for (const m of mirrors) {
    const code = await headOnce(m + "https://api.github.com/rate_limit");
    if (code && code < 500) return { ok: true, mirror: m || "直连", code };
  }
  return { ok: false, mirror: null };
}

/* ── 跑 ── */
const report = { node: process.versions.node, minNode: MIN_NODE.join("."), platform, dry: DRY };

if (!nodeVersionOk()) {
  report.fatal = `Node ${report.node} < ${MIN_NODE.join(".")}，node:sqlite 用不了`;
  console.error(`[X] ${report.fatal}`);
  console.error("    BAT 会去下官方 LTS；手动装也行：https://nodejs.org");
  process.exit(2);
}
say(`[OK] Node ${report.node}`);

report.sqlite = await sqliteOk();
if (!report.sqlite) {
  console.error("[X] node:sqlite 加载失败 —— 这个 Node 要么 < 22.5，要么是精简构建");
  process.exit(2);
}
say("[OK] node:sqlite 可用");

if (NO_TOOLS) {
  report.tools = { skipped: true };
  say("[--] 工具链自检已跳过（--no-tools / MAODIE_NO_AUTO_TOOLS=1）");
} else {
  const st = await toolsStatus();
  report.tools = st;
  say(`[OK] 工具可用 ${st.available.length}：${st.available.map((t) => t.name).join(",") || "无"}`);
  if (st.missing.length) {
    const auto = st.missing.filter((n) => AUTO_INSTALL.includes(n));
    const manual = st.missing.filter((n) => !AUTO_INSTALL.includes(n));
    say(`[..] 缺 ${st.missing.length} 个：${st.missing.join(",")}`);
    if (manual.length) say(`[--] 这几个要手动装（需 UAC）：${manual.join(",")} → winget install -e --id Insecure.Nmap`);

    if (!auto.length) {
      report.toolsAfter = st;
    } else {
      const gh = await githubReach();
      report.github = gh;
      say(`[${gh.ok ? "OK" : "!!"}] GitHub 出口：${gh.mirror || "不通（装工具的下载会失败）"}`);
      if (DRY) {
        say("[--] 演练模式，不装");
        report.toolsAfter = st;
      } else {
        say(`[..] 自动装 ${auto.join(",")}（可能要几分钟，nuclei 体积大）`);
        const r = installTools(auto);
        report.install = r;
        if (r.ok) say("[OK] 安装脚本跑完");
        else say(`[!!] 安装没跑完：${r.error}`);
        const after = await toolsStatus();
        report.toolsAfter = after;
        say(`[OK] 装完复核：可用 ${after.available.length}，仍缺 ${after.missing.join(",") || "无"}`);
      }
    }
  }
}

if (JSON_OUT) console.log(JSON.stringify(report, null, 2));

const stillMissing = report.toolsAfter?.missing?.length || 0;
// 别用 process.exit()：有 socket/子进程句柄时会被 libuv 断言打断。设 exitCode 自然退出。
process.exitCode = stillMissing ? 1 : 0;
