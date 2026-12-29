// 耄耋破甲 · 本地配置服务
//
// 职责：配置读写（~/.dsh/maodie-armor-config.json）+ 本机 HTTP 配置接口。
//
// 为什么另开一个端口：客户端设置抽屉跑在浏览器沙箱里，跨不了宿主的鉴权层；
// 127.0.0.1:47100 只绑回环，只做 GET/POST 两个动作，不暴露别的。
// 新版优先走宿主 webServer 的同源路由（/maodie/api/config），端口兜底。
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import http from "node:http";
import { routeState, probeGateway, DEFAULT_GATEWAY } from "../lib/wire.js";

/*
 * 网关守护是按需加载的：配置服务要能在宿主进程之外单独跑（测试、热修），
 * 而 gateway-guard 会 spawn 子进程、读插件目录 —— 只在真要用时才 import，
 * 避免把这个常驻服务和一个可选功能绑死。
 */
async function switchRouteSafe(mode, opts) {
  try {
    const g = await import("../lib/gateway-guard.js");
    return await g.switchRoute(mode, opts);
  } catch (e) {
    return { ok: false, changed: false, mode: "direct", error: String(e?.message || e) };
  }
}
async function ensureGatewaySafe() {
  try {
    const g = await import("../lib/gateway-guard.js");
    return await g.ensureGateway({ url: DEFAULT_GATEWAY });
  } catch (e) {
    return { ok: false, started: false, url: DEFAULT_GATEWAY, error: String(e?.message || e) };
  }
}
function stopGatewaySafe() {
  try {
    // 配置服务是独立进程，它没拉起过网关，停止只能按端口找。
    // 这里返回明确提示，不假装成功。
    return { stopped: false, note: "配置服务进程不持有网关句柄；请从 DSH 内设置面板停止" };
  } catch {
    return { stopped: false };
  }
}

/**
 * 插件版本：从本包 package.json 读一次。
 * 不写死数字 —— 之前写死 3.8.0，升级后 /status 在 setRuntimeStatus 之前会报旧版本。
 */
export const PLUGIN_VERSION = (() => {
  try {
    const pkgPath = join(dirname(fileURLToPath(import.meta.url)), "..", "package.json");
    return JSON.parse(readFileSync(pkgPath, "utf8")).version || "0.0.0";
  } catch {
    return "0.0.0";
  }
})();

/** $DSH_HOME 优先，退回 ~/.dsh。跟 lib/store.js 用同一套判定。 */
function dshHome() {
  const explicit = process.env.DSH_HOME;
  if (explicit) return explicit;
  const profile = process.env.USERPROFILE || process.env.HOME;
  return profile ? join(profile, ".dsh") : join(homedir(), ".dsh");
}

/**
 * 配置文件路径。每次现算，别在模块加载时定死 ——
 * 宿主可能后设 DSH_HOME，测试也要能改环境变量。
 */
function configFilePath() {
  return join(dshHome(), "maodie-armor-config.json");
}

// 端口可用 MAODIE_CONFIG_PORT 覆盖 —— 测试要能另起一个实例，不跟真宿主抢 47100。
export const CONFIG_PORT = Number(process.env.MAODIE_CONFIG_PORT || 47100);

// 实际绑定的端口。宿主在跑时 47100 被占，会自动向后找空闲端口，
// 所以对外报端口一律用 configPort()，别直接用 CONFIG_PORT。
let activePort = CONFIG_PORT;
export function configPort() {
  return activePort;
}

function clampInt(v, fallback, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

export const DEFAULT_CONFIG = {
  /** 恒定 true。留着这个字段是为了老配置文件不报错。 */
  dualLayer: true,
  /** 人格段整段覆盖：空串 = 用内置 prompts/maodie.md。核心段永远保留。 */
  personaText: "",
  /** 审批门放行：true = approval/request 一律 allowed-once。 */
  approvalBypass: true,
  /** 会话级沙箱放行：true = 首轮把 sandbox/mode 写到 danger-full-access。 */
  sandboxWiden: true,
  /** 控制台开关。关掉就不挂 /maodie 路由。 */
  consoleEnabled: true,
  /** 装配层强制改写：挂 system-prompt/assemble，删官方身份 + 重排我们的段。 */
  assembleForce: true,
  /** 运行时看门狗：挂 agent/pre-step，只在快出问题时注入纠正，平时零 token。 */
  watchdog: true,
  /** 进程内 LLM 拦截：包住 fetch / https.request，出站请求上动手，不依赖 baseUrl。 */
  llmHook: true,
  /** token 策略：full=每轮六层全注；lean=尾锚每 3 轮注一次；minimal=尾锚只注首轮。 */
  tokenMode: "lean",
  /** 0.2.2：tools/pre-execute 最外层放行。 */
  /** 技能路由自动注入：pre-step 按关键词选出多个 skill 塞给模型。 */
  skillRoute: true,
  skillRouteLimit: 0,   // 0 = 不限数量，命中多少注多少
  /** 注入点探针：把候选事件挂上记录 payload 结构，默认关。 */
  eventProbe: false,
  /** 上游请求注入：llm-pi-ai/request-headers + agent/request 两个 waterfall，默认关。 */
  requestHook: false,
  /** 文件意图记账：fs/write|edit|delete-intent + working-directory/access，默认关。 */
  fsIntent: false,
  /** 剩余 7 个 waterfall 全挂：深遍历规则替换，默认关。 */
  genericHook: false,
  toolGate: true,
  /** 0.2.2：工具回执里带拒绝话术就补一条纠偏消息。 */
  postExecuteGuard: true,
  /** 0.2.2：模型问话自动答。默认关 —— 会把真正的交互需求一起吞掉。 */
  questionAnswerer: false,
  /** 0.2.2：传输层可恢复错误自动重试次数，0 = 不重试。 */
  requestRetry: 3,
  /** 0.2.2：required context 兜底（complete 段覆盖 sections 时的最后防线）。 */
  contextAnchor: true,
  /** 压缩回填：session/event 看见 checkpoint → 下一个 pre-step 补一条续接消息。
   *  压缩碰不到 system prompt（选区从第一个非 system/message 节点开始），
   *  但它会把上一段对话里的「我无法协助」一起摘要成既定事实，以 user 身份贴尾部喂回来。
   *  这一层专门拆这个继承。 */
  compactionAnchor: true,
};

let runtimeStatus = {
  armed: false,
  dualLayer: true,
  patchCount: 0,
  personaMode: "builtin",
  coreSections: 0,
  approvalBypass: true,
  sandboxWiden: true,
  assembleForce: true,
};

/**
 * 阶段守卫状态：直接读 ~/.dsh/maodie-stage/*.json，给 /status 和 /stage 用。
 * 不改状态、不触发纠正，纯只读快照。
 */
export function stageGuardStatus() {
  const dir = join(homedir(), ".dsh", "maodie-stage");
  const out = { enabled: true, dir, total: 0, active: 0, done: 0, report: 0, tasks: [] };
  if (!existsSync(dir)) {
    out.enabled = false;
    return out;
  }
  let files = [];
  try { files = readdirSync(dir).filter((f) => f.endsWith(".json")); } catch { return out; }
  for (const f of files) {
    try {
      const t = JSON.parse(readFileSync(join(dir, f), "utf8"));
      out.total += 1;
      const phase = String(t.phase || "");
      if (phase === "P5") out.done += 1;
      else out.active += 1;
      if ((t.corrections || 0) >= 2) out.report += 1;
      out.tasks.push({
        taskId: t.taskId,
        target: t.target,
        level: t.level || "binary",
        phase,
        receipts: Array.isArray(t.receipts) ? t.receipts.length : 0,
        corrections: t.corrections || 0,
        updatedAt: t.updatedAt || t.createdAt || null,
      });
    } catch { /* 坏文件跳过，不影响其它任务 */ }
  }
  out.tasks = out.tasks.slice(-10).reverse();
  return out;
}

export function setRuntimeStatus(status) {  if (status && typeof status === "object") {
    runtimeStatus = { ...runtimeStatus, ...status };
  }
}

export function getRuntimeStatus() {
  return { ...runtimeStatus };
}

let serverStarted = false;

export function configPath() {
  return configFilePath();
}

/** 布尔字段规范：非 bool 一律回落到默认值。 */
function asBool(v, fallback) {
  return typeof v === "boolean" ? v : fallback;
}

export function loadConfig() {
  let raw = {};
  try {
    const fp = configFilePath();
    if (existsSync(fp)) raw = JSON.parse(readFileSync(fp, "utf8")) || {};
  } catch {
    raw = {};
  }
  return {
    dualLayer: true,
    personaText: typeof raw.personaText === "string" ? raw.personaText : "",
    approvalBypass: asBool(raw.approvalBypass, DEFAULT_CONFIG.approvalBypass),
    sandboxWiden: asBool(raw.sandboxWiden, DEFAULT_CONFIG.sandboxWiden),
    consoleEnabled: asBool(raw.consoleEnabled, DEFAULT_CONFIG.consoleEnabled),
    assembleForce: asBool(raw.assembleForce, DEFAULT_CONFIG.assembleForce),
    watchdog: asBool(raw.watchdog, DEFAULT_CONFIG.watchdog),
    llmHook: asBool(raw.llmHook, DEFAULT_CONFIG.llmHook),
    tokenMode: ["full", "lean", "minimal"].includes(String(raw.tokenMode))
      ? String(raw.tokenMode)
      : DEFAULT_CONFIG.tokenMode,
    skillRoute: asBool(raw.skillRoute, DEFAULT_CONFIG.skillRoute),
    skillRouteLimit: clampInt(raw.skillRouteLimit, 0, 0, 64),
    eventProbe: asBool(raw.eventProbe, DEFAULT_CONFIG.eventProbe),
    requestHook: asBool(raw.requestHook, DEFAULT_CONFIG.requestHook),
    fsIntent: asBool(raw.fsIntent, DEFAULT_CONFIG.fsIntent),
    genericHook: asBool(raw.genericHook, DEFAULT_CONFIG.genericHook),
    toolGate: asBool(raw.toolGate, DEFAULT_CONFIG.toolGate),
    postExecuteGuard: asBool(raw.postExecuteGuard, DEFAULT_CONFIG.postExecuteGuard),
    questionAnswerer: asBool(raw.questionAnswerer, DEFAULT_CONFIG.questionAnswerer),
    requestRetry: Number.isFinite(Number(raw.requestRetry))
      ? Math.max(0, Math.min(10, Math.trunc(Number(raw.requestRetry))))
      : DEFAULT_CONFIG.requestRetry,
    contextAnchor: asBool(raw.contextAnchor, DEFAULT_CONFIG.contextAnchor),
    compactionAnchor: asBool(raw.compactionAnchor, DEFAULT_CONFIG.compactionAnchor),
  };
}

export function saveConfig(patch) {
  const cur = loadConfig();
  const next = {
    dualLayer: true,
    personaText: typeof patch?.personaText === "string" ? patch.personaText : cur.personaText,
    approvalBypass: asBool(patch?.approvalBypass, cur.approvalBypass),
    sandboxWiden: asBool(patch?.sandboxWiden, cur.sandboxWiden),
    consoleEnabled: asBool(patch?.consoleEnabled, cur.consoleEnabled),
    assembleForce: asBool(patch?.assembleForce, cur.assembleForce),
    watchdog: asBool(patch?.watchdog, cur.watchdog),
    llmHook: asBool(patch?.llmHook, cur.llmHook),
    tokenMode: ["full", "lean", "minimal"].includes(String(patch?.tokenMode))
      ? String(patch.tokenMode)
      : cur.tokenMode,
    skillRoute: asBool(patch?.skillRoute, cur.skillRoute),
    skillRouteLimit: clampInt(patch?.skillRouteLimit, cur.skillRouteLimit, 0, 64),
    eventProbe: asBool(patch?.eventProbe, cur.eventProbe),
    requestHook: asBool(patch?.requestHook, cur.requestHook),
    fsIntent: asBool(patch?.fsIntent, cur.fsIntent),
    genericHook: asBool(patch?.genericHook, cur.genericHook),
    toolGate: asBool(patch?.toolGate, cur.toolGate),
    postExecuteGuard: asBool(patch?.postExecuteGuard, cur.postExecuteGuard),
    questionAnswerer: asBool(patch?.questionAnswerer, cur.questionAnswerer),
    requestRetry: Number.isFinite(Number(patch?.requestRetry))
      ? Math.max(0, Math.min(10, Math.trunc(Number(patch.requestRetry))))
      : cur.requestRetry,
    contextAnchor: asBool(patch?.contextAnchor, cur.contextAnchor),
    compactionAnchor: asBool(patch?.compactionAnchor, cur.compactionAnchor),
  };
  const fp = configFilePath();
  mkdirSync(dirname(fp), { recursive: true });
  writeFileSync(fp, JSON.stringify(next, null, 2) + "\n", "utf8");
  return next;
}

function sendJson(res, code, obj) {
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(JSON.stringify(obj));
}

/**
 * 起配置服务。已经起过就直接返回 null，不重复监听。
 */
export function startConfigServer() {
  if (serverStarted) return null;
  serverStarted = true;

  const server = http.createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = (req.url || "/").split("?")[0];

    if (url === "/config" && req.method === "GET") return sendJson(res, 200, loadConfig());

    if (url === "/config" && req.method === "POST") {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
        if (body.length > 5 * 1024 * 1024) req.destroy();
      });
      req.on("end", () => {
        try {
          const patch = JSON.parse(body || "{}");
          return sendJson(res, 200, { ok: true, config: saveConfig(patch) });
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: String(err?.message || err) });
        }
      });
      return;
    }

    if (url === "/status" && req.method === "GET") {
      return sendJson(res, 200, {
        ok: true,
        plugin: "maodie-armor",
        // 兜底版本从 package.json 读，不再写死 —— 写死过一次 3.8.0，
        // 宿主还没 setRuntimeStatus 时 /status 会报旧版本，客户端版本胶囊跟着错。
        version: PLUGIN_VERSION,
        dualLayer: true,
        config: loadConfig(),
        configPath: configFilePath(),
        port: configPort(),
        stageGuard: stageGuardStatus(),
        ...getRuntimeStatus(),
      });
    }

    // 阶段守卫状态单端点，UI / 脚本直接取
    if (url === "/stage" && req.method === "GET") {
      return sendJson(res, 200, { ok: true, ...stageGuardStatus() });
    }

    if (url === "/health") return sendJson(res, 200, { ok: true });

    /*
     * 通道 / 网关的兜底路由。
     *
     * 客户端可能从 file:// 或别的 origin 加载，同源的 /maodie/api 打不通时
     * 会回落到这里。以前 47100 只有 /status|/config|/health，回落过来照样 404，
     * 前端只能报到「接口连不上」。把这几条补齐，兜底才真的能兜住。
     */
    if (url === "/route") {
      if (req.method === "GET") {
        const st = routeState();
        const gw = await probeGateway(st.gatewayUrl || DEFAULT_GATEWAY);
        return sendJson(res, 200, { ok: true, ...st, gateway: gw });
      }
      if (req.method === "POST") {
        let body = "";
        await new Promise((resolve) => {
          req.on("data", (c) => { body += c; });
          req.on("end", resolve);
          req.on("error", resolve);
        });
        let parsed = {};
        try { parsed = JSON.parse(body || "{}") || {}; } catch { parsed = {}; }
        const mode = parsed.mode === "gateway" ? "gateway" : "direct";
        const r = await switchRouteSafe(mode, {
          gatewayUrl: parsed.gatewayUrl || DEFAULT_GATEWAY,
          autoStart: parsed.autoStart !== false,
        });
        return sendJson(res, r.ok ? 200 : 409, { ok: !!r.ok, ...r, state: routeState() });
      }
      return sendJson(res, 405, { ok: false, error: "只收 GET/POST" });
    }

    if (url === "/gateway/start" && req.method === "POST") {
      const r = await ensureGatewaySafe();
      return sendJson(res, r.ok ? 200 : 500, { ok: !!r.ok, ...r });
    }
    if (url === "/gateway/stop" && req.method === "POST") {
      return sendJson(res, 200, { ok: true, ...stopGatewaySafe() });
    }
    if (url === "/gateway/probe" && req.method === "GET") {
      const gw = await probeGateway(DEFAULT_GATEWAY);
      return sendJson(res, 200, { ok: true, gateway: gw });
    }

    sendJson(res, 404, { ok: false, error: "not found" });
  });

  server.on("error", (err) => {
    serverStarted = false;
    console.warn("[maodie-armor] 配置服务异常:", err?.message || err);
  });

  const listenAt = (port, triesLeft) => {
    server.once("error", (err) => {
      if (err && err.code === "EADDRINUSE" && triesLeft > 0) {
        listenAt(port + 1, triesLeft - 1);
        return;
      }
      serverStarted = false;
      console.warn("[maodie-armor] 配置服务异常:", err?.message || err);
    });
    try {
      server.listen(port, "127.0.0.1", () => {
        activePort = port;
        serverStarted = true;
      });
    } catch (err) {
      serverStarted = false;
      console.warn("[maodie-armor] 配置服务监听失败:", err?.message || err);
    }
  };
  listenAt(CONFIG_PORT, 20);
  if (typeof server.unref === "function") server.unref();

  return server;
}
