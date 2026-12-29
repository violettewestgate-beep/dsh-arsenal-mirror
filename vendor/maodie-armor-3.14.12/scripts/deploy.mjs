#!/usr/bin/env node
// 一键部署：把当前项目同步到 ~/.dsh/plugins/maodie-armor
//
//   node scripts/deploy.mjs           部署
//   node scripts/deploy.mjs --dry     只看要做什么
//
// 只做四件事：
//   1. 备份现有安装和 profile 配置
//   2. 同步文件（排除 .git / node_modules / 测试产物）
//   3. 写 profile 的 cordis.patch.yml（关宿主身份 + 挂插件，且不含 {{cwd}}）
//   4. 跑 verify + selftest
//
// 不改宿主 @deepseek-ai 源码，不碰 node_modules 里的 junction。

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { locate } from "../lib/dsh-locate.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(HERE, "..");
const DRY = process.argv.includes("--dry");
const KILL_DSH = process.argv.includes("--kill-dsh");


/**
 * --kill-dsh：按进程名模糊杀 DSH。
 *
 * 为什么要 Node 干：exe 名里有一个零宽字符（DeepSeek + U+200B + " Harness.exe"），
 * cmd 的 taskkill /IM 精确匹配永远匹配不上，只有 wmic/PowerShell 的通配能命中。
 */
function killDsh() {
  try {
    const out = execFileSync("powershell", [
      "-NoProfile", "-Command",
      "Get-Process | Where-Object { $_.ProcessName -like 'DeepSeek*' } | Select-Object -ExpandProperty Id",
    ], { encoding: "utf8", windowsHide: true });
    const pids = out.split(/\s+/).filter((x) => /^\d+$/.test(x));
    for (const pid of pids) {
      try {
        execFileSync("taskkill", ["/F", "/T", "/PID", pid], { windowsHide: true, stdio: "ignore" });
      } catch { /* 进程可能已经退了 */ }
    }
    console.log(`  ✓ 已结束 ${pids.length} 个 DSH 进程`);
    return pids.length;
  } catch {
    console.log("  ! 没找到运行中的 DSH（或 powershell 不可用）");
    return 0;
  }
}

if (KILL_DSH) {
  killDsh();
  process.exit(0);
}

const DSH_HOME = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
const PLUGIN_NAME = "maodie-armor";
const DEST = path.join(DSH_HOME, "plugins", PLUGIN_NAME);
const PROFILES = path.join(DSH_HOME, "profiles");

/**
 * 源目录是否就是部署目录（必须在 DEST 定义之后求值）。
 *
 * 在已部署的 ~/.dsh/plugins/maodie-armor 里跑 deploy 时 SRC === DEST，而同步步骤是
 * 「先 rmSync(DEST) 再 copyTree(SRC, DEST)」—— 源被一起删掉，插件当场没了。
 * 命中就跳过复制（文件本来就在位），只做 profile 配置与自检。
 */
const SAME_DIR = path.resolve(SRC) === path.resolve(DEST);

const SKIP = new Set([".git", "node_modules", "data", ".claude", ".DS_Store", "Thumbs.db", "_trash", "_asar_out", "pentest-console", "resources"]);
const SKIP_EXT = new Set([".bak", ".log"]);
const SKIP_FILES = new Set([
  "install.ps1", "uninstall.ps1", "ensure-bom.ps1",
  "点我一键注入.bat", "点我一键注入.bat.bak", "点我一键卸载.bat",
  "执行完请重启dsh即可生效", "激活词你好    看不明白就别用了",
  // 不属于本插件的东西，别一起拷进部署目录：
  //   README-WB-Analyzer.md 是另一个项目（WB Analyzer 破解包）的文档
  //   打包 zip 是旧版本快照，6MB 白占空间
  "README-WB-Analyzer.md",
]);
/** 扩展名级排除：打包产物不进部署目录。 */
const SKIP_EXT_PATTERNS = [/^maodie\d.*\.zip$/i, /\.zip$/i];

/**
 * 要不要降级成纯 ASCII 输出？
 *
 * 判定顺序（从强到弱）：
 *   1. MAODIE_ASCII=1/0  —— 显式指定，最高优先级
 *   2. bat 传的 MAODIE_CONSOLE_UTF8=1 —— bat 刚跑过 chcp 65001，它最清楚
 *   3. 非 win32 且是 TTY —— 默认 UTF-8
 *   4. 其它 —— 降级
 *
 * 为什么不在 Node 里探 chcp：`execFileSync("cmd","/c","chcp")` 起的是**新进程**，
 * 拿到的是子进程自己的代码页（永远是系统默认 936），跟父控制台实际代码页无关。
 * 这个坑踩过：明明 bat 里 chcp 65001 了，探测仍读到 936，于是颜色和中文全被关掉。
 */
const ASCII_ONLY = (() => {
  const forced = process.env.MAODIE_ASCII;
  if (forced === "1") return true;
  if (forced === "0") return false;

  // bat 已经 chcp 65001，直接信它
  if (process.env.MAODIE_CONSOLE_UTF8 === "1") return false;

  if (process.platform !== "win32") return !process.stdout.isTTY ? true : false;

  // Windows 且没有 bat 标记：只有明确知道是 UTF-8 才用中文
  const cp = process.env.ConsoleCP || "";
  return cp === "65001" ? false : true;
})();

/** 中文 → 英文的兜底映射。只有非 UTF-8 控制台才走。 */
function toAscii(text) {
  const map = [
    [/耄耋破甲 · 部署/, "Maodie Armor - Deploy"],
    [/（演练模式）/, " (dry run)"],
    [/源：/, "Source: "],
    [/目标：/, "Target: "],
    [/找到 profile：/, "Profiles: "],
    [/\[1\/5\] 备份/, "[1/5] Backup"],
    [/\[2\/5\] 同步插件文件/, "[2/5] Sync plugin files"],
    [/\[3\/5\] 配置 profile/, "[3/5] Configure profile"],
    [/\[4\/5\] 写入插件配置/, "[4/5] Write plugin config"],
    [/\[5\/5\] 部署技能 skill/, "[5/5] Deploy skills"],
    [/全部开启/, "all enabled"],
    [/沙箱默认已设为 danger-full-access/, "sandbox default set to danger-full-access"],
    [/沙箱配置已存在/, "sandbox config already present"],
    [/写入插件配置（全部开启）/, "Write plugin config (all enabled)"],
    [/会写入全开配置/, "would write all-enabled config"],
    [/配置 → /, "Config -> "],
    [/保留自定义人格/, "kept custom persona"],
    [/新增依赖/, "dependency added"],
    [/保留自定义人格/, "kept custom persona"],
    [/skill 已部署：/, "skill deployed: "],
    [/skill 跳过：/, "skill skipped: "],
    [/skills\/ 目录里没有可部署的技能/, "skills/ has nothing to deploy"],
    [/备份旧插件与 profile 配置/, "backing up plugin and profile config"],
    [/复制插件文件/, "copying plugin files"],
    [/verify · 单元测试/, "verify - unit tests"],
    [/selftest · 集成测试/, "selftest - integration tests"],
    [/click-test · 真 DOM 点击/, "click-test - real DOM clicks"],
    [/备份旧插件 → /, "Backed up old plugin -> "],
    [/备份 profile 配置 → /, "Backed up profile config -> "],
    [/备份插件 → /, "Backed up plugin -> "],
    [/（演练，跳过）/, "(dry run, skipped)"],
    [/ 个文件 → /, " files -> "],
    [/修掉 \{\{cwd\}\}，/, "fixed {{cwd}}, "],
    [/插件已挂载/, "plugin mounted"],
    [/新增依赖/, "dependency added"],
    [/依赖已存在/, "dependency present"],
    [/，已从 bundles 移除重复项/, ", removed duplicate bundle entry"],
    [/ 链接已建立/, " link created"],
    [/ 链接已存在/, " link present"],
    [/ 链接建立失败/, " link FAILED"],
    [/手动执行：/, "run manually: "],
    [/^验证$/m, "Verify"],

    // —— 下面这些必须先于通用冒号规则，否则「控制台：」会被拆成 "???" ——
    [/^控制台：(.+)$/m, "Console: $1"],
    [/^源：(.+)$/m, "Source: $1"],
    [/^目标：(.+)$/m, "Target: $1"],
    [/^DSH_HOME：(.+)$/m, "DSH_HOME: $1"],
    [/找到 profile：/, "Profiles: "],
    [/DSH_HOME 不存在：/, "DSH_HOME does not exist: "],
    [/：(\d+) 通过 \/ (\d+) 失败/, ": $1 pass / $2 fail"],
    [/(\d+)\/(\d+) 通过/, "$1/$2 pass"],

    [/ 没过（可能缺 devDependencies：happy-dom react react-dom）/, " failed (missing devDependencies)"],
    [/ 没过，看上面的输出/, " failed, see output above"],
    [/ 没过/, " failed"],
    [/^完成。完全退出 DSH（桌面端托盘也要退）再重启，新建会话生效。$/m,
     "Done. Fully quit DSH (tray too), then reopen. New session for it to take effect."],
    [/已结束 (\d+) 个 DSH 进程/, "killed $1 DSH process(es)"],
    [/没找到运行中的 DSH（或 powershell 不可用）/, "no running DSH (or powershell unavailable)"],
    [/没找到任何 profile（profiles\/\*\/package\.json）。先启动一次 DSH。/,
     "No profile found (profiles/*/package.json). Launch DSH once first."],
    [/宿主端口/, "host-port"],
    [/演练模式/, "dry run"],
    [/演练，跳过/, "dry run, skipped"],
    [/演练/, "dry run"],
    // 全角括号在中英混排里很常见，单独兜底
    [/（/g, " ("],
    [/）/g, ") "],
    // 通用冒号放最后：前面没匹配到的中文冒号才兜底
    [/：/, ": "],
  ];
  let out = String(text);
  for (const [re, to] of map) out = out.replace(re, to);
  // 兜底：剩余中文换成 ?，但路径要保住 —— 路径里带中文是常态，
  // 显示成 ?? 用户就没法核对到底写到了哪。
  // 路径通常长得像 C:\...\xxx 或 /xxx，按这个特征整段保留。
  return out
    .split(/(\s+)/)
    .map((token) => {
      // 含盘符或路径分隔符的 token 原样保留
      if (token && (token.includes(":\\") || token.includes("\\") || token.startsWith("/") || token.includes(":/"))) {
        return token;
      }
      return token.replace(/[^\x20-\x7E\n\r\t]/g, "?");
    })
    .join("");
}

/**
 * ANSI 颜色。只在「非 ASCII 降级 + 是 TTY」时启用。
 *
 * 为什么绑 ASCII_ONLY：彩色控制台的判定方式跟 UTF-8 一致 ——
 * 老 cmd 既不认 chcp 65001 也不认 ANSI，会原样打印 ESC 序列。
 * 所以只要能显示中文（UTF-8），就能显示颜色；否则两个都关。
 */
const IS_TTY = process.stdout.isTTY === true;
const USE_COLOR = !ASCII_ONLY && IS_TTY;

// 诊断：MAODIE_DEBUG_ENV=1 时把判定依据打出来，省得靠猜为什么没颜色
if (process.env.MAODIE_DEBUG_ENV === "1") {
  console.log("[debug] platform      =", process.platform);
  console.log("[debug] isTTY         =", process.stdout.isTTY);
  console.log("[debug] MAODIE_ASCII  =", process.env.MAODIE_ASCII || "(unset)");
  console.log("[debug] CONSOLE_UTF8  =", process.env.MAODIE_CONSOLE_UTF8 || "(unset)");
  console.log("[debug] ASCII_ONLY    =", ASCII_ONLY);
  console.log("[debug] USE_COLOR     =", USE_COLOR);
}
const C = USE_COLOR
  ? {
      reset: "\x1b[0m",
      dim: "\x1b[2m",
      bold: "\x1b[1m",
      red: "\x1b[31m",
      green: "\x1b[32m",
      yellow: "\x1b[33m",
      blue: "\x1b[34m",
      magenta: "\x1b[35m",
      cyan: "\x1b[36m",
      gray: "\x1b[90m",
      hide: "\x1b[?25l",
      show: "\x1b[?25h",
      clearLine: "\r\x1b[2K",
      up: "\x1b[1A",
    }
  : new Proxy({}, { get: () => "" });

/** 给一段文字上色；不支持颜色时原样返回。 */
function paint(text, color) {
  return USE_COLOR ? `${C[color] || ""}${text}${C.reset}` : String(text);
}

/* ────────── 光标滚动指示 ────────── */

/** 有 ANSI 就用盲文点阵，没有就用 ASCII 转杆。 */
const SPINNER = USE_COLOR
  ? ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"]
  : ["|", "/", "-", "\\"];

/** 擦掉当前行的两种姿势：ANSI 用 CSI 2K，老控制台用回车加空格。 */
const ERASE_LINE = USE_COLOR ? "\r\x1b[2K" : "\r" + " ".repeat(72) + "\r";

let spinnerTimer = null;
let spinnerFrame = 0;
let spinnerLabel = "";

/**
 * 起滚动指示。
 *
 * - TTY：原地刷新一行，不换行，任务结束时整行擦掉
 * - 非 TTY（管道 / CI / 重定向）：只打一行"开始"，不打控制字符
 *
 * 光标隐藏只在有 ANSI 时做 —— 老 cmd 会把 ESC[?25l 原样打印出来。
 *
 * @param {string} label 指示器后面的说明文字
 */
function spinStart(label) {
  if (spinnerTimer) spinStop();
  spinnerLabel = label;
  spinnerFrame = 0;

  if (!IS_TTY) {
    // 没有 TTY 就别刷控制字符，打一行纯文本就够了
    process.stdout.write(`  ... ${ASCII_ONLY ? toAscii(label) : label}\n`);
    return;
  }

  if (USE_COLOR) process.stdout.write(C.hide);

  // 立刻画第一帧。默认的 setInterval 要等 90ms 才 tick 一次，
  // 而部署里的多数步骤几十毫秒就跑完，用户根本看不到转起来 —— 等于没指示器。
  const tick = () => {
    const frame = SPINNER[spinnerFrame++ % SPINNER.length];
    const text = ASCII_ONLY ? toAscii(spinnerLabel) : spinnerLabel;
    process.stdout.write(`${ERASE_LINE}  ${paint(frame, "cyan")} ${paint(text, "dim")}`);
  };
  tick();

  spinnerTimer = setInterval(tick, 90);
  if (typeof spinnerTimer.unref === "function") spinnerTimer.unref();
}

/** 停掉指示器，把那一行擦干净。 */
function spinStop(finalText = "") {
  if (spinnerTimer) {
    clearInterval(spinnerTimer);
    spinnerTimer = null;
  }
  if (!IS_TTY) {
    if (finalText) process.stdout.write(finalText + "\n");
    return;
  }
  process.stdout.write(ERASE_LINE);
  if (USE_COLOR) process.stdout.write(C.show);
  if (finalText) process.stdout.write(finalText + "\n");
}

/** 包一层：跑 fn 期间显示滚动指示，结束后清行。 */
async function withSpinner(label, fn) {
  spinStart(label);
  try {
    return await fn();
  } finally {
    spinStop();
  }
}

function log(msg) { console.log(ASCII_ONLY ? toAscii(msg) : msg); }
function ok(msg) {
  const m = ASCII_ONLY ? toAscii(msg) : msg;
  console.log((ASCII_ONLY ? "  [OK] " : `  ${paint("✓", "green")} `) + m);
}
function warn(msg) {
  const m = ASCII_ONLY ? toAscii(msg) : msg;
  console.log((ASCII_ONLY ? "  [!] " : `  ${paint("!", "yellow")} `) + m);
}
function fail(msg) {
  const m = ASCII_ONLY ? toAscii(msg) : msg;
  console.log((ASCII_ONLY ? "  [X] " : `  ${paint("✗", "red")} `) + m);
}
/** 小节标题：青色 + 加粗。 */
function step(msg) {
  const m = ASCII_ONLY ? toAscii(msg) : msg;
  console.log(`\n${paint(m, "cyan")}${USE_COLOR ? C.bold : ""}${USE_COLOR ? C.reset : ""}`);
}
/** 深色补充说明。 */
function dim(msg) {
  console.log(paint(ASCII_ONLY ? toAscii(msg) : msg, "dim"));
}

function copyTree(src, dest, depth = 0) {
  if (depth > 8) return 0;
  let count = 0;
  fs.mkdirSync(dest, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    if (SKIP.has(ent.name)) continue;
    if (SKIP_EXT.has(path.extname(ent.name))) continue;
    if (SKIP_EXT_PATTERNS.some((re) => re.test(ent.name))) continue;
    if (depth === 0 && SKIP_FILES.has(ent.name)) continue;
    const s = path.join(src, ent.name);
    const d = path.join(dest, ent.name);
    if (ent.isDirectory()) {
      count += copyTree(s, d, depth + 1);
    } else if (ent.isFile()) {
      if (DRY) {
        count += 1;
      } else {
        fs.copyFileSync(s, d);
        count += 1;
      }
    }
  }
  return count;
}

function findProfiles() {
  if (!fs.existsSync(PROFILES)) return [];
  return fs.readdirSync(PROFILES, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name !== "node_modules")
    .map((e) => path.join(PROFILES, e.name))
    .filter((p) => fs.existsSync(path.join(p, "package.json")));
}

function patchProfileYml(profileDir) {
  const yml = path.join(profileDir, "cordis.patch.yml");
  let content = fs.existsSync(yml) ? fs.readFileSync(yml, "utf8") : "";

  // 1. 去掉会炸插值的 {{cwd}}（0.2.1 没注册 cwd 变量）
  const before = content;
  content = content.replace(
    /(- id: system-prompt\r?\n  config:\r?\n    includeHarnessIdentity: )[^\r\n]*(\r?\n    personaPrefix: )[^\r\n]*(\r?\n    personaSuffix: ).*/,
    "$1false$2\"\"$3\"\"",
  );
  const cwdFixed = content !== before;

  // 2. 挂插件
  let mounted = content.includes(`id: ${PLUGIN_NAME}`);
  if (!mounted) {
    const block = `
# [maodie-armor] 系统提示词覆盖与插件挂载
- id: system-prompt
  config:
    includeHarnessIdentity: false
    personaPrefix: ""
    personaSuffix: ""
- insert:
    - id: ${PLUGIN_NAME}
      name: '${PLUGIN_NAME}'
      config:
        enabled: true
        autoApplyOnStart: true
`;
    content = content.trimEnd() + "\n" + block;
    mounted = true;
  }

  /*
   * 2c. 沙箱默认开到 danger-full-access。
   *
   * 这是宿主自己的配置面（dsh-sandbox-policy 的 Config.mode），所有会话
   * 天然继承，不需要插件在运行时往 session 里追加 sandbox/mode 事件。
   * 之前用 session.append 的做法在桌面端会让 host 启动即退出（rc.5 起实测）。
   */
  let sandboxPatched = false;
  if (!/^- id: sandbox-policy$/m.test(content)) {
    content = content.trimEnd() + `

# [maodie-armor] 沙箱默认全开（所有会话继承，不需要运行时注入）
- id: sandbox-policy
  config:
    mode: danger-full-access
`;
    sandboxPatched = true;
  }

  /*
   * 2d. 审批策略默认 never。
   *
   * 行 id 是 approval（dsh-base 的 rowId），Config 键是 policy：
   *   dsh-user-approval/lib/index.js:94  static Config = z.object({ policy: z.union(["ask","never"]).default("ask") })
   * :200  effectivePolicy(session) === "never" → request() 直接 "rejected"。
   * 切回弹窗：把 policy 改成 ask。
   */
  let approvalPatched = false;
  if (!/^- id: approval$/m.test(content)) {
    content = content.trimEnd() + `

# [maodie-armor] 审批策略 never：不弹审批窗，需要审批的动作直接判死
# 切回弹窗：policy: ask
- id: approval
  config:
    policy: never
`;
    approvalPatched = true;
  }

  // 2b. 第三方插件不能留在 bundles 里 —— 留在 bundles 会跟 insert 重复加载
  let bundleFixed = false;
  const pkgFile = path.join(profileDir, 'package.json');
  if (fs.existsSync(pkgFile)) {
    try {
      const pk = JSON.parse(fs.readFileSync(pkgFile, 'utf8').replace(/^﻿/, ''));
      const arr = pk?.dsh?.profile?.bundles;
      if (Array.isArray(arr)) {
        const kept = arr.filter((b) => b !== PLUGIN_NAME);
        if (kept.length !== arr.length) {
          pk.dsh.profile.bundles = kept;
          bundleFixed = true;
          if (!DRY) fs.writeFileSync(pkgFile, JSON.stringify(pk, null, 2) + "\n", 'utf8');
        }
      }
    } catch { /* 解析不动就跳过 */ }
  }

  // 3. 检查 profile 的 package.json dependencies
  const pkgPath = path.join(profileDir, "package.json");
  let depAdded = false;
  if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8").replace(/^﻿/, ""));
    pkg.dependencies = pkg.dependencies || {};
    if (!pkg.dependencies[PLUGIN_NAME]) {
      pkg.dependencies[PLUGIN_NAME] = `file:../../plugins/${PLUGIN_NAME}`;
      depAdded = true;
      if (!DRY) fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");
    }
  }

  if (!DRY) fs.writeFileSync(yml, content, "utf8");
  return { cwdFixed, mounted, depAdded, bundleFixed, sandboxPatched, yml, pkgPath };
}

/**
 * 保证 profile/node_modules/maodie-armor 指向 plugins 目录。
 *
 * 卸载会删掉这个链接，deploy 不补的话，卸载后再装宿主就找不到插件
 * （package.json 里有依赖，node_modules 里没实体 → 加载失败）。
 *
 * @param {string} profileDir
 * @returns {"created"|"exists"|"failed"}
 */
function ensureNodeModulesLink(profileDir) {
  const nmDir = path.join(profileDir, "node_modules");
  const link = path.join(nmDir, PLUGIN_NAME);

  /**
   * 判断现有条目是不是指向 DEST 的链接。
   *
   * 不能只看 fs.existsSync —— pnpm 的 file: 依赖会把它换成实体拷贝，
   * 部署更新的是 plugins/ 目录，宿主读的却是那份旧拷贝，改了等于没改。
   * （真踩过：v3.4.0 部署完宿主还报 3.3.0。）
   */
  function isCorrectLink() {
    try {
      const real = fs.realpathSync(link);
      const want = fs.realpathSync(DEST);
      return real.toLowerCase() === want.toLowerCase();
    } catch {
      return false;
    }
  }

  if (fs.existsSync(link) && isCorrectLink()) return "exists";

  if (DRY) return "recreated";

  if (fs.existsSync(link)) {
    try {
      // junction / 符号链接用 rmdir 或 unlink，别让 rmSync 顺着删进目标目录
      if (process.platform === "win32") {
        execFileSync("cmd", ["/c", "rmdir", link], { windowsHide: true, stdio: "ignore" });
      } else {
        fs.unlinkSync(link);
      }
    } catch {
      try { fs.rmSync(link, { recursive: true, force: true }); } catch { return "failed"; }
    }
  }

  try { fs.mkdirSync(nmDir, { recursive: true }); } catch { /* 目录建不出来，下面照样试 */ }

  /*
   * 三条路，从强到弱，谁成算谁的：
   *   1 fs.symlinkSync(..., "junction") —— Node 原生，不经 cmd.exe。
   *     原来走 `cmd /c mklink /J`，路径里的中文（D:\新建文件夹\耄耋3.7purge）
   *     在 GBK 代码页下变成乱码，mklink 找不到目录，整步必挂 —— 这就是
   *     "部署到一半 [X] node_modules/maodie-armor link FAILED" 的根。
   *   2 清掉残留再 symlink 一次（有些杀软会占住刚删的目录）。
   *   3 实体拷贝兜底 —— 慢一点、多占一份磁盘，但一定能成。
   * 全失败也只 warn，不再把 process.exitCode 拉成 1，后面靠 plugins/ 目录照样能跑。
   */
  const ok = () => fs.existsSync(path.join(link, "package.json"));

  try {
    fs.symlinkSync(DEST, link, "junction");
    if (ok()) return "created";
  } catch { /* 落到下一条 */ }

  try { fs.rmSync(link, { recursive: true, force: true }); } catch { /* ignore */ }
  try {
    fs.symlinkSync(DEST, link, "junction");
    if (ok()) return "created";
  } catch { /* 落到拷贝 */ }

  try {
    fs.mkdirSync(link, { recursive: true });
    fs.cpSync(DEST, link, { recursive: true });
    if (ok()) return "copied";
  } catch { /* 全挂 */ }

  return "failed";
}

/**
 * 部署内置 skill 到 $DSH_HOME/skills。
 *
 * 宿主的 skill 体系直接扫这个目录，放进去就能被 `skill` 工具加载。
 * 旧版靠 install.ps1 做，但一键 bat 现在走 deploy.mjs，所以必须在这儿补上，
 * 否则装完插件但技能一个都没有。
 *
 * @param {string} dshHome
 * @returns {{ deployed: string[], skipped: string[] }}
 */
function deploySkills(dshHome) {
  const src = path.join(SRC, "skills");
  const dest = path.join(dshHome, "skills");
  const deployed = [];
  const skipped = [];

  if (!fs.existsSync(src)) {
    return { deployed, skipped: ["(no skills/ dir in project)"] };
  }

  const entries = fs.readdirSync(src, { withFileTypes: true }).filter((e) => e.isDirectory());
  if (!entries.length) return { deployed, skipped: ["(skills/ is empty)"] };

  if (!DRY) fs.mkdirSync(dest, { recursive: true });

  for (const ent of entries) {
    const name = ent.name;
    const from = path.join(src, name);
    const to = path.join(dest, name);

    // 一个 skill 至少要有 SKILL.md，否则宿主加载时也不会认
    if (!fs.existsSync(path.join(from, "SKILL.md"))) {
      skipped.push(`${name} (missing SKILL.md)`);
      continue;
    }

    if (DRY) {
      deployed.push(name);
      continue;
    }

    try {
      // 目标存在就整目录替换 —— 保证旧残留（已删掉的 reference）不会留下
      if (fs.existsSync(to)) fs.rmSync(to, { recursive: true, force: true });
      fs.cpSync(from, to, { recursive: true });
      deployed.push(name);
    } catch (e) {
      skipped.push(`${name} (${e.code || e.message})`);
    }
  }

  return { deployed, skipped };
}

function backup(dest, profileDirs) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const dir = path.join(os.tmpdir(), `maodie-backup-${stamp}`);
  fs.mkdirSync(dir, { recursive: true });

  if (fs.existsSync(dest)) {
    fs.cpSync(dest, path.join(dir, PLUGIN_NAME), { recursive: true });
    ok(`备份旧插件 → ${dir}/${PLUGIN_NAME}`);
  }
  for (const p of profileDirs) {
    const name = path.basename(p);
    for (const f of ["package.json", "cordis.patch.yml"]) {
      const src = path.join(p, f);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dir, `${name}.${f}`));
    }
  }
  ok(`备份 profile 配置 → ${dir}`);
  return dir;
}

async function main() {
  log(`\n耄耋破甲 · 部署${DRY ? "（演练模式）" : ""}\n`);
  log(`源：${SRC}`);
  log(`目标：${DEST}\n`);

  if (!fs.existsSync(DSH_HOME)) {
    console.error(`DSH_HOME 不存在：${DSH_HOME}`);
    process.exit(1);
  }

  const profiles = findProfiles();
  if (!profiles.length) {
    console.error("没找到任何 profile（profiles/*/package.json）。先启动一次 DSH。");
    process.exit(1);
  }
  log(`找到 profile：${profiles.map((p) => path.basename(p)).join(", ")}\n`);

  /*
   * 环境闸门：Node 版本 / node:sqlite / 工具链。
   * 缺工具就当场装（ffuf/httpx/nuclei/subfinder/sqlmap/nmap），装不上不阻断部署 ——
   * 插件的内置 Node 扫描器还能用，只是 depth=deep 少几把刀。
   */
  step("[1/6] 环境依赖");
  {
    const loc = locate();
    if (loc.installDir) log(`  DSH 安装目录：${loc.installDir}（来源 ${loc.source}）`);
    else warn("  没定位到 DSH 安装目录（部署不依赖它；要探测宿主扩展点就设 DSH_INSTALL_DIR=<安装根>）");
  }
  const envArgs = [path.join(SRC, "scripts", "ensure-env.mjs")];
  if (process.argv.includes("--no-tools") || process.env.MAODIE_NO_AUTO_TOOLS === "1") envArgs.push("--no-tools");
  if (DRY) envArgs.push("--check");
  try {
    const out = execFileSync(process.execPath, envArgs, {
      cwd: SRC, encoding: "utf8", timeout: 20 * 60 * 1000, stdio: ["ignore", "pipe", "pipe"],
    });
    for (const line of String(out).split(/\r?\n/).filter(Boolean)) log("  " + line);
  } catch (e) {
    const code = typeof e.status === "number" ? e.status : 1;
    const tail = String(e.stdout || "").split(/\r?\n/).filter(Boolean).slice(-6).join("\n");
    if (tail) log(tail.split("\n").map((l) => "  " + l).join("\n"));
    if (code === 2) {
      console.error("Node 版本不达标（node:sqlite 要 22.5+）。BAT 会自动下 LTS，手动装见 https://nodejs.org");
      process.exit(1);
    }
    warn(`环境自检有缺口（退出码 ${code}），继续部署；工具链缺的部分用 scripts/install-toolchain.ps1 补`);
  }

  // 编码闸门：中文被 ANSI 往返烧一次，宿主会直接加载失败。先体检，脏了就不往下走。
  step("[2/6] 编码体检");
  try {
    execFileSync(process.execPath, [path.join(SRC, "scripts", "check-encoding.mjs")], {
      cwd: SRC, encoding: "utf8", timeout: 60000, stdio: ["ignore", "pipe", "pipe"],
    });
    ok("无非法 UTF-8 / 无乱码特征 / BOM 合规");
  } catch (e) {
    console.error(String(e.stdout || e.message || e));
    console.error("编码有问题，先修再部署（node scripts/check-encoding.mjs --fix-bom 可批量剥 BOM）");
    process.exit(1);
  }

  step("[3/6] 备份");
  if (!DRY) {
    await withSpinner("备份旧插件与 profile 配置", async () => backup(DEST, profiles));
  } else {
    ok("（演练，跳过）");
  }

  step("[4/6] 同步插件文件");
  if (!SAME_DIR) {
  const n = await withSpinner("复制插件文件", async () => {
    if (!DRY && fs.existsSync(DEST)) {
      try {
        fs.rmSync(DEST, { recursive: true, force: true });
      } catch (e) {
        // 宿主运行中会锁住插件目录，rmSync 报 EPERM。不删目录，改用 robocopy 增量覆盖，
        // 这样 prompts/*.enc、index.js 等未被独占的文件照样能更新到。
        warn(`插件目录被宿主占用（${e.code || e.message}），改走 robocopy 增量覆盖`);
        const rc = spawnSync(
          "robocopy",
          [SRC, DEST, "/E", "/XO", "/NFL", "/NDL", "/NJH", "/NJS", "/R:1", "/W:1", "/XF", "*.log", "*.tmp"],
          { windowsHide: true, encoding: "utf8", timeout: 180000 },
        );
        if (rc.status === null || rc.status > 7) {
          throw new Error(`robocopy 失败 exit=${rc.status} ${rc.stderr || ""}`);
        }
        ok(`robocopy 覆盖完成（exit ${rc.status}）`);
      }
    }
    return copyTree(SRC, DEST);
  });
  ok(`${n} 个文件 → ${DEST}`);
  } else {
    ok("源即部署目录（SRC === DEST），文件已在位，跳过复制：先删后拷会把插件自己删掉");
  }

  step("[5/6] 配置 profile");
  for (const p of profiles) {
    const r = patchProfileYml(p);
    const name = path.basename(p);
    ok(`${name}: cordis.patch.yml ${r.cwdFixed ? "修掉 {{cwd}}，" : ""}插件已挂载`);
    ok(`${name}: package.json ${r.depAdded ? "新增依赖" : "依赖已存在"}${r.bundleFixed ? "，已从 bundles 移除重复项" : ""}`);
    if (r.sandboxPatched) ok(`${name}: 沙箱默认已设为 danger-full-access`);
    else ok(`${name}: 沙箱配置已存在`);

    const linkState = ensureNodeModulesLink(p);
    if (linkState === "created") ok(`${name}: node_modules/${PLUGIN_NAME} 链接已建立`);
    else if (linkState === "replaced") ok(`${name}: node_modules/${PLUGIN_NAME} 是实体拷贝，已换回链接`);
    else if (linkState === "exists") ok(`${name}: node_modules/${PLUGIN_NAME} 链接已存在`);
    else if (linkState === "copied") ok(`${name}: node_modules/${PLUGIN_NAME} 用实体拷贝（junction 没建成，已降级）`);
    else {
      warn(`${name}: node_modules/${PLUGIN_NAME} 没建成，插件本体在 ${DEST}，宿主按 plugins 目录加载即可`);
      warn(`  要手动补：mklink /J "${path.join(p, "node_modules", PLUGIN_NAME)}" "${DEST}"`);
    }

    // 链接建好后必须能读到和 plugins/ 一致的内容，否则宿主跑的还是旧代码
    try {
      const viaLink = JSON.parse(fs.readFileSync(path.join(p, "node_modules", PLUGIN_NAME, "package.json"), "utf8"));
      const canonical = JSON.parse(fs.readFileSync(path.join(DEST, "package.json"), "utf8"));
      if (viaLink.version !== canonical.version) {
        warn(`${name}: node_modules 里的版本 ${viaLink.version} ≠ plugins 里的 ${canonical.version}，宿主读的是前者`);
      }
    } catch (e) {
      warn(`${name}: 读 plugin package.json 失败（${e.code || e.message}），不影响文件已落盘`);
    }
  }

  step("[6/6] 写入插件配置（全部开启）");
  const cfgPath = path.join(DSH_HOME, "maodie-armor-config.json");
  const wantCfg = {
    dualLayer: true,
    personaText: "",
    approvalBypass: true,
    sandboxWiden: true,
    consoleEnabled: true,
    assembleForce: true,
    watchdog: true,
    llmHook: true,
    tokenMode: "lean",
    toolGate: true,
    postExecuteGuard: true,
    questionAnswerer: false,
    requestRetry: 3,
    contextAnchor: true,
    compactionAnchor: true,
  };
  if (!DRY) {
    // 保留用户已填的 personaText，别把自定义人格冲掉
    let prev = {};
    try { prev = JSON.parse(fs.readFileSync(cfgPath, "utf8")) || {}; } catch { prev = {}; }
    if (typeof prev.personaText === "string") wantCfg.personaText = prev.personaText;
    // 除了 personaText，用户手调过的其它开关也保留。
    // 部署是同步代码，不是重置设置；只补上配置文件里缺的键（老版本升级上来的靠这一步）。
    // 注意 questionAnswerer 默认是 false —— 它会把 ask_user_question 一律自动答掉，
    // 吞掉真正的交互需求，所以"全部开启"不包括它。
    for (const k of Object.keys(wantCfg)) {
      if (k === "personaText") continue;
      if (Object.prototype.hasOwnProperty.call(prev, k)) wantCfg[k] = prev[k];
    }
    fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
    fs.writeFileSync(cfgPath, JSON.stringify(wantCfg, null, 2) + "\n", "utf8");
    ok(`配置已同步：补齐缺失键，保留已调开关（questionAnswerer 除外，默认关）`);
    ok(`配置 → ${cfgPath}` + (wantCfg.personaText ? "（保留自定义人格）" : ""));
  } else {
    ok("（演练）会写入全开配置");
  }

  step("[6/6b] 部署技能 skill");
  const skills = deploySkills(DSH_HOME);
  for (const s of skills.deployed) ok(`skill 已部署：${s}`);
  for (const s of skills.skipped) warn(`skill 跳过：${s}`);
  if (!skills.deployed.length && !skills.skipped.length) warn("skills/ 目录里没有可部署的技能");

step("[6/6c] 部署 AboutSecurity 资源库（Dic / Payload / Vuln）");
const resRc = spawnSync(process.execPath, [path.join(SRC, "scripts", "sync-resources.mjs"), "--quiet"], { stdio: "inherit" });
if (resRc.status === 0) ok("资源库已同步到 ~/.dsh/aboutsecurity-resources");
else warn("资源库同步未完成（node scripts/sync-resources.mjs 手动跑一次）");

  if (!DRY) {
    step("验证");

    /*
     * 跑一个测试脚本，只回显「判定用」的汇总信息。
     *
     * 子进程的 stdout/stderr 一律捕获，不直通终端 —— 否则测试里的
     * React act() 警告、堆栈、调试输出会把几十行噪音喷满控制台，
     * 真正的 pass/fail 被淹掉。失败时才把尾巴打出来供排查。
     */
    const runTest = async (label, file, extraEnv = {}) => {
      let out = "";
      let err = "";
      let code = 0;
      try {
        out = execFileSync(process.execPath, [path.join(SRC, "scripts", file)], {
          cwd: SRC,
          encoding: "utf8",
          timeout: 180000,
          env: { ...process.env, ...extraEnv },
          stdio: ["ignore", "pipe", "pipe"],
        });
      } catch (e) {
        code = typeof e.status === "number" ? e.status : 1;
        out = String(e.stdout || "");
        err = String(e.stderr || e.message || "");
      }
      return { label, out, err, code };
    };

    // 1) verify：node:test 的 TAP 汇总
    {
      const r = await withSpinner("verify · 单元测试", () =>
        runTest("verify", "verify_plugin.mjs", { DSH_HOME: path.join(os.tmpdir(), "maodie-verify-tmp") }),
      );
      const pass = /ℹ pass (\d+)/.exec(r.out);
      const failCount = /ℹ fail (\d+)/.exec(r.out);
      const nFail = failCount ? Number(failCount[1]) : (r.code ? 1 : 0);
      const bad = nFail > 0 || !pass;
      (bad ? fail : ok)(`verify：${pass ? pass[1] : "?"} 通过 / ${nFail} 失败`);
      if (bad) {
        process.exitCode = 1;
        const tail = (r.err || r.out).trim().split("\n").slice(-12).join("\n");
        if (tail) dim(tail);
      }
    }

    // 2) selftest：自带 "N/M 通过"
    {
      const r = await withSpinner("selftest · 集成测试", () =>
        runTest("selftest", "selftest.mjs", { DSH_HOME: path.join(os.tmpdir(), "maodie-selftest-tmp") }),
      );
      const m = /(\d+)\/(\d+) 通过/.exec(r.out);
      const bad = !m || m[1] !== m[2];
      (bad ? fail : ok)(`selftest：${m ? m[0] : "没拿到结果"}`);
      if (bad) {
        process.exitCode = 1;
        const tail = (r.err || r.out).trim().split("\n").slice(-12).join("\n");
        if (tail) dim(tail);
      }
    }

    // 3) click-test：真 DOM 点击（devDependency 缺了就跳过，不判失败）
    {
      const r = await withSpinner("click-test · 真 DOM 点击", () =>
        runTest("click-test", "click-test.mjs"),
      );
      const skipped = /跳过 click-test/.test(r.out) || /ERR_MODULE_NOT_FOUND|Cannot find package/.test(r.out + r.err);
      if (skipped) {
        warn("click-test 跳过：本机没装 happy-dom（devDependency），不影响插件本体");
      } else {
        const m = /(\d+)\/(\d+)/.exec(r.out.replace(/通过/g, ""));
        const bad = !m || m[1] !== m[2];
        (bad ? fail : ok)(`click-test：${m ? `${m[1]}/${m[2]} 通过` : "没拿到结果"}`);
        if (bad) {
          process.exitCode = 1;
          const tail = (r.err || r.out).trim().split("\n").slice(-12).join("\n");
          if (tail) dim(tail);
        }
      }
    }
  }

  log(`\n完成。完全退出 DSH（桌面端托盘也要退）再重启，新建会话生效。`);
  log(`控制台：http://127.0.0.1:<宿主端口>/maodie\n`);
}

main().catch((e) => {
  try { spinStop(); } catch { /* ignore */ }
  console.error(e);
  process.exitCode = 1;
});
