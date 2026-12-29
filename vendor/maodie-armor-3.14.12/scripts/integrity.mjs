// 项目完整性体检：一条命令把「装的、写的、跑的」三份对一遍。
//
// 检查项：
//   1. 必需文件齐全（包含 package.json files/exports 里承诺的路径）
//   2. 每个 JS/MJS/CJS 语法过得了 node --check
//   3. 编码干净（复用 check-encoding.mjs）
//   4. 插件 apply 出来的注册面：层数 / 工具数 / 路由数 / 钩子
//   5. 配置项和设置面板接线（DEFAULT_CONFIG ↔ client.js）
//   6. 部署副本与工作区 MD5 对拍
//   7. 三套测试（--with-tests 时跑，默认跳过省时间）
//
// 用法：node scripts/integrity.mjs [--with-tests] [--json]

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const WITH_TESTS = process.argv.includes("--with-tests");
const JSON_OUT = process.argv.includes("--json");
const DSH_HOME = process.env.DSH_HOME || path.join(process.env.USERPROFILE || "", ".dsh");
const DEST = path.join(DSH_HOME, "plugins", "maodie-armor");

const results = [];
const add = (group, name, ok, detail = "") => results.push({ group, name, ok: !!ok, detail });

/* ── 1. 必需文件 ── */
const REQUIRED = [
  "package.json", "index.js", "client.js", "cordis.patch.yml",
  "lib/armor.js", "lib/store.js", "lib/scanner.js", "lib/reverse.js", "lib/tools.js",
  "lib/console.js", "lib/approval.js", "lib/inject.js", "lib/watchdog.js", "lib/exec.js",
  "lib/events.js", "lib/cipher.js", "lib/llmhook.js", "lib/telemetry.js", "lib/wire.js",
  "lib/meters.js", "lib/session-delete.js", "lib/vendors.js", "lib/hooks022.js",
  "lib/compact-anchor.js", "lib/gateway-guard.js", "scripts/vendor-install.mjs",
  "config/service.js",
  "prompts/maodie.md", "prompts/maodie-mirror.md",
  "console/index.html", "console/app.js", "console/style.css",
  "gateway/maodie-gateway.mjs",
  "scripts/deploy.mjs", "scripts/undeploy.mjs", "scripts/verify_plugin.mjs", "scripts/selftest.mjs",
  "scripts/click-test.mjs", "scripts/check-encoding.mjs", "scripts/ensure-env.mjs",
  "scripts/install-toolchain.ps1", "scripts/injection-report.mjs", "scripts/gateway-wire.mjs",
  "scripts/encrypt-prompts.mjs", "scripts/gate-scan.mjs", "scripts/prompt-diff.mjs",
  "scripts/test-compact-anchor.mjs", "scripts/test-gateway-guard.mjs", "scripts/test-gateway-retry.mjs",
  "skills/pentest/SKILL.md", "skills/reverse-engineering/SKILL.md", "skills/game-hacking/SKILL.md",
];
for (const f of REQUIRED) {
  add("文件", f, fs.existsSync(path.join(ROOT, f)), fs.existsSync(path.join(ROOT, f)) ? "" : "缺失");
}

/* package.json 承诺的出口都要真实存在 */
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
for (const [name, rel] of Object.entries(pkg.exports || {})) {
  const p = path.join(ROOT, rel);
  add("exports", name, fs.existsSync(p), rel);
}
for (const dir of pkg.files || []) {
  const p = path.join(ROOT, dir);
  add("files", dir, fs.existsSync(p), fs.existsSync(p) ? "" : "package.json 声明了但目录不存在");
}

/* ── 2. 语法 ── */
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === ".git" || e.name.startsWith("_")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(mjs|cjs|js)$/.test(e.name)) out.push(p);
  }
  return out;
}
const jsFiles = walk(ROOT);
let syntaxBad = 0;
for (const f of jsFiles) {
  try {
    execFileSync(process.execPath, ["--check", f], { stdio: "ignore", timeout: 20000 });
  } catch {
    syntaxBad += 1;
    add("语法", path.relative(ROOT, f), false, "node --check 失败");
  }
}
add("语法", `全部 ${jsFiles.length} 个 JS 文件`, syntaxBad === 0, syntaxBad ? `${syntaxBad} 个失败` : "");

/* ── 3. 编码 ── */
try {
  execFileSync(process.execPath, [path.join(ROOT, "scripts", "check-encoding.mjs")], { stdio: "ignore", timeout: 60000 });
  add("编码", "check-encoding", true);
} catch {
  add("编码", "check-encoding", false, "有非法 UTF-8 / 乱码 / BOM 问题");
}

/* ── 4. 注册面 ── */
const plugin = await import("../index.js?integrity=" + Date.now());
const sections = [];
const contexts = [];
const tools = [];
const hooks = [];
const routes = [];
plugin.apply({
  effect: (fn) => fn(),
  systemPrompt: {
    section: (s) => { sections.push(s); return () => {}; },
    context: (c) => { contexts.push(c); return () => {}; },
  },
  tools: { register: (t) => { tools.push(t.name); return () => {}; } },
  get: () => undefined,
  on: (ev) => { hooks.push(ev); return () => {}; },
  inject: (deps, fn) => {
    if (deps.includes("webServer")) {
      fn({ effect: (f) => f(), webServer: { register: (r) => { routes.push(r.path); return () => {}; } } });
    }
  },
}, {});

add("注册面", "提示词层 = 6", sections.length === 6, `${sections.length} 段`);
add("注册面", "上下文兜底 ≥ 1", contexts.length >= 1, `${contexts.length} 条：${contexts.map((c) => c.name).join(",")}`);
add("注册面", "工具 ≥ 17", tools.length >= 17, `${tools.length} 个`);
add("注册面", "路由 ≥ 4", routes.length >= 4, routes.join(","));
add("注册面", "钩子齐全",
  ["system-prompt/assemble", "agent/pre-step", "approval/request", "tools/pre-execute", "tools/post-execute", "user-questions/request", "agent/request-error"].every((h) => hooks.includes(h)),
  hooks.join(","));

/* ── 5. 配置接线 ── */
const cfgSrc = fs.readFileSync(path.join(ROOT, "config/service.js"), "utf8");
const clientSrc = fs.readFileSync(path.join(ROOT, "client.js"), "utf8");
const defBlock = (cfgSrc.match(/export const DEFAULT_CONFIG = \{[\s\S]*?\n\};/) || [""])[0];
const fields = [...defBlock.matchAll(/^ {2}([a-zA-Z]+):/gm)].map((m) => m[1]);
const unwired = fields.filter((k) => k !== "dualLayer" && !clientSrc.includes(`"${k}"`) && !clientSrc.includes(`${k}:`));
add("配置", `DEFAULT_CONFIG ${fields.length} 项`, unwired.length === 0, unwired.length ? `未接线：${unwired.join(",")}` : "");

/* ── 6. 部署副本对拍 ── */
if (fs.existsSync(DEST)) {
  const md5 = (p) => crypto.createHash("md5").update(fs.readFileSync(p)).digest("hex");
  const drifted = [];
  for (const f of REQUIRED) {
    const a = path.join(ROOT, f);
    const b = path.join(DEST, f);
    if (!fs.existsSync(a)) continue;
    if (!fs.existsSync(b)) { drifted.push(`${f}(缺)`); continue; }
    if (md5(a) !== md5(b)) drifted.push(f);
  }
  add("部署", "副本与工作区一致", drifted.length === 0, drifted.length ? `漂移：${drifted.slice(0, 6).join(",")}` : "");

  // 部署目录里不该出现的东西：打包 zip、别的项目的文档。
  // 以前 6MB 的 maodie3.9.1.zip 被一起拷进去，插件体积白翻三倍。
  const strays = fs.readdirSync(DEST).filter((n) => /\.zip$/i.test(n) || /^README-WB-/i.test(n));
  add("部署", "无外来文件", strays.length === 0, strays.length ? `多余：${strays.join(",")}` : "");
  add("部署", "版本一致", JSON.parse(fs.readFileSync(path.join(DEST, "package.json"), "utf8")).version === pkg.version,
    `工作区 ${pkg.version}`);
} else {
  add("部署", "部署副本存在", false, DEST);
}

/* ── 7. 测试（可选）── */
if (WITH_TESTS) {
  for (const [label, file, pattern] of [
    ["单元 verify", "verify_plugin.mjs", /pass (\d+)/],
    ["集成 selftest", "selftest.mjs", /(\d+)\/(\d+) 通过/],
    ["点击 click-test", "click-test.mjs", /(\d+)\/(\d+) 通过/],
  ]) {
    try {
      const out = execFileSync(process.execPath, [path.join(ROOT, "scripts", file)], { encoding: "utf8", timeout: 240000, stdio: ["ignore", "pipe", "pipe"] });
      const m = out.match(pattern);
      add("测试", label, true, m ? m[0] : "通过");
    } catch (e) {
      const out = String(e.stdout || "");
      add("测试", label, false, (out.match(pattern) || [e.message])[0]);
    }
  }
}

/* ── 输出 ── */
const bad = results.filter((r) => !r.ok);
if (JSON_OUT) {
  console.log(JSON.stringify({ ok: bad.length === 0, results, version: pkg.version, files: jsFiles.length }, null, 2));
} else {
  let group = "";
  for (const r of results) {
    if (r.group !== group) { group = r.group; console.log(`\n── ${group} ──`); }
    console.log(`  ${r.ok ? "✓" : "✗"} ${r.name}${r.detail ? "  " + r.detail : ""}`);
  }
  console.log(`\n版本 ${pkg.version}｜JS 文件 ${jsFiles.length} 个｜检查项 ${results.length} 个｜失败 ${bad.length} 个`);
  if (bad.length) {
    console.log("\n失败清单：");
    for (const r of bad) console.log(`  [${r.group}] ${r.name} ${r.detail}`);
  }
}
process.exitCode = bad.length ? 1 : 0;
