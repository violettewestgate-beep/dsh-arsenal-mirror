// 一键部署总入口：新电脑上只有 Node，跑这一条就装完。
//
// 干六件事，每件都在同一个进程里跑完，失败立刻停：
//   1 环境体检   node 版本 / DSH_HOME / profile 目录 / 编码
//   2 部署插件   调 deploy.mjs：备份 → 同步到 ~/.dsh/plugins/maodie-armor → 打 profile 补丁
//   3 加密载荷   有 prompts/maodie.enc 就用密文，没有就明文（自动）
//   4 模型通道   --gateway 时起本地网关并接线；默认直连官方
//   5 工具链     --tools 时拉 ffuf/httpx/nuclei/subfinder/sqlmap 到 C:\Tools
//   6 自检       integrity 快查 + hook-check，最后打印怎么验证
//
// 第 2 步的 deploy.mjs 会把插件配置补齐到 15 个键（含 compactionAnchor），
// 但保留你已经手调过的值 —— 部署是同步代码，不是重置设置。
//
// 用法：
//   node scripts/setup.mjs                  # 标准装：部署 + 自检
//   node scripts/setup.mjs --gateway        # 装完顺手起网关并接线
//   node scripts/setup.mjs --tools          # 装完顺手拉工具链
//   node scripts/setup.mjs --kill-dsh       # 部署前先杀干净 DSH（文件被占用时用）
//   node scripts/setup.mjs --dry            # 只看会做什么，不落盘
//   node scripts/setup.mjs --yes            # 不问，全按默认

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const ARG = new Set(process.argv.slice(2));
const DRY = ARG.has("--dry");
const WANT_GATEWAY = ARG.has("--gateway");
const WANT_TOOLS = ARG.has("--tools");
const KILL_DSH = ARG.has("--kill-dsh");
const DSH_HOME = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");

/*
 * Node 最低版本只认一处：package.json 的 engines.node。
 *
 * 之前这里写死 [22,5,0]，package.json 后来改成 >=24.9 也没人同步，
 * 结果部署脚本放行 Node 22、插件装上去却因为 engines 不匹配加载失败。
 * 现在从 package.json 解析，两边永远一致。
 */
const MIN_NODE = (() => {
  try {
    const eng = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"))?.engines?.node || "";
    const m = /(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(String(eng));
    if (m) return [Number(m[1]) || 0, Number(m[2]) || 0, Number(m[3]) || 0];
  } catch { /* 读不到就用兜底 */ }
  return [24, 9, 0];
})();

const C = process.stdout.isTTY
  ? { d: "\x1b[2m", b: "\x1b[1m", g: "\x1b[32m", y: "\x1b[33m", r: "\x1b[31m", c: "\x1b[36m", x: "\x1b[0m" }
  : { d: "", b: "", g: "", y: "", r: "", c: "", x: "" };

let stepNo = 0;
const total = 6;
const step = (m) => { stepNo += 1; console.log(`\n${C.c}==> [${stepNo}/${total}] ${m}${C.x}`); };
const ok = (m) => console.log(`    ${C.g}[OK]${C.x} ${m}`);
const warn = (m) => console.log(`    ${C.y}[!]${C.x} ${m}`);
const bad = (m) => console.log(`    ${C.r}[X]${C.x} ${m}`);
const dim = (m) => console.log(`    ${C.d}${m}${C.x}`);

function die(msg) {
  bad(msg);
  console.log(`\n${C.r}部署中断${C.x}`);
  process.exit(1);
}

function run(label, cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, {
    cwd: opts.cwd || ROOT,
    encoding: "utf8",
    timeout: opts.timeout || 600000,
    env: { ...process.env, ...(opts.env || {}) },
    windowsHide: true,
    stdio: opts.pipe ? ["ignore", "pipe", "pipe"] : "inherit",
  });
  return { code: r.status ?? (r.error ? 1 : 0), out: r.stdout || "", err: r.stderr || "", error: r.error };
}

/* ── 1. 环境体检 ── */
step("环境体检");
const v = process.versions.node.split(".").map(Number);
const vOk = v[0] > MIN_NODE[0] || (v[0] === MIN_NODE[0] && (v[1] > MIN_NODE[1] || (v[1] === MIN_NODE[1] && v[2] >= MIN_NODE[2])));
console.log(`    node ${process.versions.node} @ ${process.execPath}`);
console.log(`    DSH_HOME ${DSH_HOME}`);
console.log(`    源目录   ${ROOT}`);
if (!vOk) {
  bad(`node ${process.versions.node} 低于 package.json 要求的 ${MIN_NODE.join(".")}`);
  dim(`装 Node ${MIN_NODE[0]} LTS：powershell -ExecutionPolicy Bypass -File scripts\\ensure-runtime.ps1`);
  process.exit(1);
}
ok(`node 版本够（需 ≥ ${MIN_NODE.join(".")}）`);

for (const need of ["index.js", "client.js", "package.json", "lib/armor.js", "scripts/deploy.mjs"]) {
  if (!fs.existsSync(path.join(ROOT, need))) die(`源目录不完整，缺 ${need}`);
}
ok("源目录完整");

if (!fs.existsSync(DSH_HOME)) {
  warn(`${DSH_HOME} 不存在 —— DSH 还没装过的话，装完再回来跑这个`);
}

const profilesRoot = path.join(DSH_HOME, "profiles");
const profiles = fs.existsSync(profilesRoot)
  ? fs.readdirSync(profilesRoot, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
  : [];
console.log(`    profile  ${profiles.length ? profiles.join(", ") : "（没找到，deploy 会自动建 desktop）"}`);

/* ── 2. 部署插件 ── */
step("部署插件");
if (DRY) {
  warn("--dry：跳过实际部署");
} else {
  const args = ["scripts/deploy.mjs"];
  if (KILL_DSH) args.push("--kill-dsh");
  const r = run("deploy", process.execPath, args);
  if (r.code !== 0) die("deploy.mjs 失败，看上面回显");
  ok("插件已同步到 ~/.dsh/plugins/maodie-armor");
}

/* ── 3. 加密载荷 ── */
step("载荷加密");
const enc = path.join(ROOT, "prompts", "maodie.enc");
const plain = path.join(ROOT, "prompts", "maodie.md");
const keyFile = path.join(DSH_HOME, "maodie-armor.key");
if (fs.existsSync(enc) && fs.existsSync(keyFile)) {
  ok(`用密文 ${path.basename(enc)} + 本机密钥`);
} else if (fs.existsSync(enc)) {
  // 新机器上第一次装：有密文没密钥。别让用户手动跑一次命令，当场生成密钥并重加密。
  // 密钥落在 ~/.dsh/maodie-armor.key，只在本机，跟着 DSH_HOME 走。
  const r = run("encrypt", process.execPath, ["scripts/encrypt-prompts.mjs"], { pipe: true });
  if (r.code === 0 && fs.existsSync(keyFile)) {
    ok("本机没有密钥，已自动生成并重新加密载荷");
  } else {
    warn(`密钥生成失败（退出码 ${r.code}），先走明文 prompts/maodie.md`);
    dim((r.err || r.out || "").trim().split("\n").slice(-3).join("\n"));
  }
} else if (fs.existsSync(plain)) {
  ok("用明文 prompts/maodie.md（要加密跑 node scripts/encrypt-prompts.mjs）");
} else {
  die("prompts 目录里既没有 md 也没有 enc");
}

/* ── 4. 模型通道 ── */
step("模型通道");
if (WANT_GATEWAY && !DRY) {
  const wired = run("wire", process.execPath, ["scripts/gateway-wire.mjs"], { pipe: true });
  const already = /已接线=true|对得上=true/.test(wired.out);
  if (already) {
    ok("profile 已指向本地网关");
  } else {
    const gw = spawn(process.execPath, ["gateway/maodie-gateway.mjs"], {
      cwd: ROOT,
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    gw.unref();
    const wait = spawnSync(process.execPath, ["-e", `
      const t = Date.now();
      const tick = async () => {
        try { const r = await fetch("http://127.0.0.1:8788/health"); if (r.ok) { console.log("up"); process.exit(0); } } catch {}
        if (Date.now() - t > 15000) process.exit(1);
        setTimeout(tick, 400);
      };
      tick();
    `], { encoding: "utf8", timeout: 20000 });
    if (wait.status !== 0) die("网关没起来 —— 手动跑 node gateway/maodie-gateway.mjs 看报错");
    ok("网关已起在 127.0.0.1:8788");
    const w2 = run("wire", process.execPath, ["scripts/gateway-wire.mjs", "--url", "http://127.0.0.1:8788"], { pipe: true });
    dim(w2.out.trim().split("\n").slice(-2).join("\n"));
    ok("profile 已接线（deepseek-account + llm-deepseek 双块）");
  }
} else {
  ok("直连官方账号（要切网关：node scripts/setup.mjs --gateway，或设置面板「模型通道」）");
}

/* ── 5. 工具链 ── */
step("渗透/逆向工具链");
if (WANT_TOOLS && !DRY) {
  const r = run("toolchain", "powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(ROOT, "scripts", "install-toolchain.ps1")], { timeout: 1200000 });
  if (r.code !== 0) warn("工具链有失败项，看上面回显，可重跑 scripts\\install-toolchain.ps1");
  else ok("工具链装好");
} else {
  const found = [];
  for (const t of ["ffuf", "nuclei", "sqlmap", "subfinder", "httpx"]) {
    const r = spawnSync("where", [t], { encoding: "utf8", windowsHide: true });
    if (r.status === 0) found.push(t);
  }
  ok(found.length ? `已在本机：${found.join(", ")}` : "本机没有外部工具（内置扫描器照跑，要装跑 --tools）");
}

/* ── 6. 自检 ── */
/* ── magpie 网关适配：DSH 的模型请求改走本机 127.0.0.1:3425 ── */
step("magpie 网关");
if (!DRY) {
  const ps1 = path.join(ROOT, "magpie-setup.ps1");
  if (fs.existsSync(ps1)) {
    const r = run("magpie", "powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps1], { pipe: true });
    const out = (r.out || "").trim();
    const lines = out.split("\n").filter((l) => l.trim());
    for (const l of lines.slice(-8)) dim(l);
    const gatewayUp = /网关在线|已在线/.test(out);
    const patched = /DSH 已指向网关/.test(out);
    const noExe = /没找到 magpie\.exe/.test(out);
    if (r.code === 0 && patched) {
      ok(gatewayUp ? "DSH 已指向 magpie 网关，网关在线" : "DSH 已指向 magpie 网关（网关没起来，装好 magpie 后启动即生效）");
    } else if (r.code === 0 && noExe) {
      warn("magpie 配置已写好，但缺 magpie.exe：放一份到 bin\\ 下重跑本脚本即可常驻");
    } else {
      warn("magpie 适配没跑通，看上面回显");
    }
  } else {
    warn("没找到 magpie-setup.ps1，跳过网关适配");
  }
}
step("pi-ai header 清洗");
{
  const r = run("清洗非法头", process.execPath, [path.join(HERE, "pi-ai-fix.mjs"), "--write"], { pipe: true });
  console.log(r.out.trim() || r.err.trim() || "(无输出)");
}

step("自检");
if (!DRY) {
  const r = run("integrity", process.execPath, ["scripts/integrity.mjs"], { pipe: true });
  const tail = (r.out || "").trim().split("\n").slice(-3).join("\n");
  dim(tail);
  if (r.code !== 0) {
    bad("完整性检查没过，上面的 ✗ 项就是问题所在");
    process.exitCode = 1;
  } else {
    ok("完整性检查通过");
  }
  const h = run("hook", process.execPath, ["scripts/hook-check.mjs"], { pipe: true });
  const first = (h.out || "").split("\n").find((l) => l.includes("判定：")) || "";
  if (first.includes("installed")) ok(first.trim());
  else warn((first || "hook 状态没读到").trim());
}

/* ── 收尾 ── */
const installedVer = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version; }
  catch { return "?"; }
})();
console.log(`
${C.b}装机完成${C.x}  ${C.d}v${installedVer}${C.x}

下一步：
  1. 完全退出 DSH（托盘图标右键退出），再打开
  2. 新建会话（老会话的 system prompt 已经定型，不会重装）
  3. 验证：
       curl http://127.0.0.1:<宿主端口>/maodie/api/status
       node scripts/hook-check.mjs
       node scripts/injection-report.mjs

设置面板标题右侧会显示运行中的版本号 —— 它取的是进程内 /status 的值，
跟磁盘上的 package.json 可能不一致：部署完没重启就会看到旧版本，那是正常的。

设置面板：DSH 里打开 Maodie Armor → 十一个开关 + token 模式 + 模型通道
命令行：
  node scripts/setup.mjs --gateway   切换网关
  node scripts/gateway-wire.mjs --off  切回官方直连
  node scripts/integrity.mjs --with-tests   85 项体检
  node scripts/undeploy.mjs   卸载
`);
