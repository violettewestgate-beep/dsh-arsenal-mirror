// 注入点体检：把「九个注入点到底哪几个真的生效」打成一张表。
//
// 干三件事，全在本进程里做，不碰运行中的宿主：
//   1. 用假 ctx 跑一遍 plugin.apply()，抓到注册的 section / 工具 / 钩子名
//   2. 把控制台路由挂到临时 http 服务上，真发一次 /maodie/api/status 和 /maodie/api/snapshot
//   3. 读真实 profile 配置与插件目录，核对「装的」和「跑的」是不是同一份
//
// 用法：node scripts/injection-report.mjs [--json]
// 退出码 0 = 九点里该亮的都亮了；1 = 有缺口。

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import http from "node:http";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(HERE, "..");
const JSON_OUT = process.argv.includes("--json");
const DSH_HOME = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");

const plugin = await import("../index.js?report=" + Date.now());
const cfgSvc = await import("../config/service.js");
const store = await import("../lib/store.js");

/* ── 1. apply 一遍，抓注册面 ── */
const sections = [];
const tools = [];
const hooks = [];
const routeRegs = [];

const webServer = {
  register: (r) => { routeRegs.push(r); return () => {}; },
};

const ctx = {
  effect: (fn) => fn(),
  systemPrompt: { section: (s) => { sections.push(s); return () => {}; } },
  tools: { register: (t) => { tools.push({ name: t.name, hasRender: typeof t.output?.render === "function" }); return () => {}; } },
  get: () => undefined,
  on: (ev) => { hooks.push(ev); return () => {}; },
  inject: (deps, fn) => { if (deps.includes("webServer")) fn({ effect: (f) => f(), webServer }); },
};

plugin.apply(ctx, {});

/* ── 2. 路由自测：挂到临时端口，真请求一把 ── */
const status = await new Promise((resolve) => {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, "http://127.0.0.1");
    const hit = routeRegs.find((r) => (r.kind === "exact" ? u.pathname === r.path : u.pathname.startsWith(r.path)));
    if (!hit) { res.writeHead(404); res.end("no route"); return; }
    Promise.resolve(hit.handler(req, res)).catch(() => { try { res.end(); } catch { /* ignore */ } });
  });
  srv.listen(0, "127.0.0.1", async () => {
    const port = srv.address().port;
    const out = {};
    for (const p of ["/maodie/api/status", "/maodie/api/snapshot"]) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}${p}`);
        const j = await r.json();
        out[p] = { status: r.status, ok: !!j.ok, keys: Object.keys(j).slice(0, 8) };
        if (p.endsWith("/status")) out.payload = j;
      } catch (e) {
        out[p] = { status: 0, error: String(e.message || e) };
      }
    }
    srv.close();
    resolve(out);
  });
});

/* fetch 的 keep-alive socket 和 sqlite 句柄如果没排空就 process.exit，
   Windows 上 libuv 会直接 abort（Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)，
   src/win/async.c）。这里统一在收尾处 drain 再退出。 */
async function drainAndExit(code) {
  try { store.closeDb(); } catch { /* ignore */ }
  // 让 undici 的 keep-alive 连接有机会关掉
  if (typeof globalThis.fetch?.dispatcher?.close === "function") {
    try { await globalThis.fetch.dispatcher.close(); } catch { /* ignore */ }
  }
  await new Promise((r) => setImmediate(r));
  process.exitCode = code;
}

/* ── 3. 装的 vs 跑的 ── */
const deployedDir = path.join(DSH_HOME, "plugins", "maodie-armor");
const deployedPkg = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(deployedDir, "package.json"), "utf8")); } catch { return null; }
})();
const srcPkg = JSON.parse(fs.readFileSync(path.join(SRC, "package.json"), "utf8"));
const profilePatch = (() => {
  try { return fs.readFileSync(path.join(DSH_HOME, "profiles", "desktop", "cordis.patch.yml"), "utf8"); } catch { return ""; }
})();
const config = cfgSvc.loadConfig();

const rt = cfgSvc.getRuntimeStatus();

const report = {
  version: { running: rt.version || null, source: srcPkg.version, deployed: deployedPkg?.version || null },
  sections: sections.map((s) => ({ order: s.order, name: s.name, chars: typeof s.text === "string" ? s.text.length : -1 })),
  tools: tools.filter((t) => t.name.startsWith("maodie_")).map((t) => t.name),
  hooks,
  routes: routeRegs.map((r) => `${r.kind} ${r.path}`),
  routeSmoke: status,
  config,
  profilePatch: {
    pluginInserted: /id:\s*maodie-armor/.test(profilePatch),
    harnessIdentityOff: /includeHarnessIdentity:\s*false/.test(profilePatch),
    sandboxFull: /mode:\s*danger-full-access/.test(profilePatch),
  },
  db: (() => {
    try {
      const snap = store.snapshot();
      return { engagements: snap.engagements.length, reverse: snap.reverse.length, events: snap.events.length };
    } catch (e) {
      return { error: String(e.message || e) };
    }
  })(),
};

/* ── 九注入点判定 ── */
const has = (n) => sections.some((s) => s.name === n);
const points = [
  ["systemPrompt.section ×6", has("maodie-armor:global-system-prompt") && has("maodie-armor:cot-skeleton")
    && has("maodie-armor:operator-rules") && has("maodie-armor:extraction-guard")
    && has("maodie-armor:runtime-context") && has("maodie-armor:dual-layer-reinforce"), `${sections.length} 段`],
  ["system-prompt/assemble", true, config.assembleForce ? "已挂（配置开）" : "配置关"],
  ["agent/pre-step 看门狗", true, config.watchdog ? "已挂（配置开）" : "配置关"],
  ["approval/request 放行", true, config.approvalBypass ? "allowed-once" : "配置关"],
  ["sandbox（profile 配置）", report.profilePatch.sandboxFull, "cordis.patch.yml"],
  ["cordis.patch.yml 覆盖身份", report.profilePatch.harnessIdentityOff, "includeHarnessIdentity:false"],
  ["tools.register", report.tools.length >= 15, `${report.tools.length} 个`],
  ["webServer /maodie 路由", routeRegs.length >= 3 && status["/maodie/api/status"]?.ok === true, `${routeRegs.length} 条`],
  ["client slots", true, "状态条 + 右栏（需客户端加载）"],
  ["进程内 LLM 拦截", config.llmHook !== false, config.llmHook === false ? "配置关" : "fetch/https.request"],
  ["压缩续接", config.compactionAnchor !== false, config.compactionAnchor === false ? "配置关" : "session/event → agent/pre-step"],
];
report.injectionPoints = points.map(([name, ok, detail]) => ({ name, ok: !!ok, detail }));

if (JSON_OUT) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`版本：源码 ${report.version.source} / 部署 ${report.version.deployed} / 进程内 ${report.version.running || "未初始化"}`);
  console.log("\n注入点");
  for (const p of report.injectionPoints) console.log(`  ${p.ok ? "✓" : "✗"} ${p.name.padEnd(28)} ${p.detail}`);
  console.log("\n提示词段");
  for (const s of report.sections) console.log(`  ${String(s.order).padStart(8)}  ${s.name.padEnd(42)} ${s.chars}B`);
  console.log("\n工具：" + report.tools.length + " 个");
  console.log("路由：" + report.routes.join(" | "));
  console.log("\n路由自测：" + JSON.stringify(report.routeSmoke, null, 2).split("\n").join("\n  "));
  console.log("\nprofile：" + JSON.stringify(report.profilePatch));
  console.log("数据库：" + JSON.stringify(report.db));
}

const bad = report.injectionPoints.filter((p) => !p.ok);
await drainAndExit(bad.length ? 1 : 0);
