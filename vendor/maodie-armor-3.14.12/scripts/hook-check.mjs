// hook 装没装上：一条命令定性，别再靠猜。
//
// 判定逻辑（按可靠度排）：
//   1. 读 ~/.dsh/maodie-hook.log 里所有 {kind:"install"} 的 pid
//   2. 读运行中的 DeepSeek Harness 进程 pid 集合
//   3. 交集非空 → hook 真在宿主里装上了
//      交集为空但有 install 行 → 那些是测试/deploy 子进程，宿主没加载（要重启）
//      一条 install 行都没有 → 插件 3b 段没跑到（部署副本版本旧，或代码里有异常）
//
// 附带统计：拦截次数 / 注入次数 / 跳过次数 / 最近 5 条请求 / trace 模式是否开过。
//
// 用法：node scripts/hook-check.mjs [--json]

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const JSON_OUT = process.argv.includes("--json");
const DSH_HOME = process.env.DSH_HOME || path.join(process.env.USERPROFILE || "", ".dsh");
const LOG = path.join(DSH_HOME, "maodie-hook.log");

function readLines(p) {
  try {
    return fs.readFileSync(p, "utf8").split(/\r?\n/).filter(Boolean);
  } catch {
    return [];
  }
}

/** 运行中的宿主 pid。 */
function hostPids() {
  try {
    const out = execFileSync(
      "powershell",
      ["-NoProfile", "-Command", "Get-Process | Where-Object { $_.ProcessName -like 'DeepSeek*' } | ForEach-Object { $_.Id }"],
      { encoding: "utf8", timeout: 15000, windowsHide: true, stdio: ["ignore", "pipe", "ignore"] },
    );
    return out.split(/\s+/).map((x) => Number(x)).filter(Boolean);
  } catch {
    return [];
  }
}

const entries = readLines(LOG).map((line) => {
  try { return JSON.parse(line); } catch { return null; }
}).filter(Boolean);

const installs = entries.filter((e) => e.kind === "install");
const chats = entries.filter((e) => e.kind === "chat");
const hooks = entries.filter((e) => e.via && e.action);
const traces = entries.filter((e) => e.kind === "trace");
const installPids = [...new Set(installs.map((e) => Number(e.pid)).filter(Boolean))];
const pids = hostPids();
const hit = installPids.filter((p) => pids.includes(p));

let verdict;
let advice;
if (hit.length) {
  verdict = "installed";
  advice = "hook 已在宿主进程里装上，看到的拦截记录就是真的";
} else if (installPids.length) {
  verdict = "not-in-host";
  advice = "install 行都来自测试/deploy 子进程，宿主没加载 —— 完全退出 DSH（托盘也退）再重开";
} else if (entries.length) {
  verdict = "no-install-line";
  advice = "日志里有记录但没有 install 行 —— 部署副本是加诊断前的版本，跑一次 node scripts/deploy.mjs 再重启";
} else {
  verdict = "no-log";
  advice = "日志是空的 —— 插件的 3b 段没跑到。看 config 里 llmHook 是否 true，再看宿主启动有没有报错";
}

const last = (arr, n = 5) => arr.slice(-n).map((e) => ({
  at: String(e.at || "").slice(11, 19),
  via: e.via || e.kind,
  action: e.action || "",
  host: e.host || "",
  model: e.model || "",
  msgs: e.msgs ?? null,
  onTarget: e.onTarget,
}));

const report = {
  ok: verdict === "installed",
  verdict,
  advice,
  log: { file: LOG, entries: entries.length, installs: installs.length, chats: chats.length, traces: traces.length },
  installPids,
  hostPids: pids,
  intersects: hit,
  counts: {
    injected: hooks.filter((e) => e.action === "injected").length,
    skipped: hooks.filter((e) => e.action === "skipped").length,
    viaFetch: hooks.filter((e) => e.via === "fetch").length,
    viaHttps: hooks.filter((e) => e.via === "https" || e.via === "http").length,
  },
  recent: last(entries, 6),
  traceMode: installs.some((e) => e.trace === true),
};

if (JSON_OUT) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const zh = {
    installed: "已装进宿主",
    "not-in-host": "没进宿主（要重启）",
    "no-install-line": "副本版本旧（要重新部署）",
    "no-log": "日志空（3b 段没跑到）",
  }[verdict];
  console.log(`\n判定：${zh}  [${verdict}]`);
  console.log(`日志：${LOG}`);
  console.log(`  记录 ${report.log.entries} 条｜install ${report.log.installs}｜chat ${report.log.chats}｜trace ${report.log.traces}`);
  console.log(`  install pid：${installPids.join(",") || "无"}`);
  console.log(`  宿主 pid  ：${pids.join(",") || "没找到 DeepSeek 进程"}`);
  console.log(`  交集      ：${hit.join(",") || "无"}`);
  console.log(`拦截统计：注入 ${report.counts.injected}｜跳过 ${report.counts.skipped}｜fetch ${report.counts.viaFetch}｜https ${report.counts.viaHttps}｜trace 模式 ${report.traceMode ? "开过" : "没开"}`);
  if (report.recent.length) {
    console.log("最近记录：");
    for (const r of report.recent) console.log(`  ${r.at} ${r.via} ${r.action} ${r.host} ${r.model} ${r.msgs ?? ""}`);
  }
  console.log(`\n下一步：${advice}`);
}
process.exitCode = report.ok ? 0 : 1;
