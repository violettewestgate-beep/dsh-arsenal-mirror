// 耄耋 · 网关守护（v3.10）
//
// ── 为什么要有这个文件 ──
//
// 上次把 DSH 搞坏的真凶不是网关本身，是**接线时没人问网关活没活**：
//
//   setRoute("gateway")  → 往 profile 写 inferenceOrigin: http://127.0.0.1:8788
//   gateway 没起          → 每条请求 ECONNREFUSED
//   DSH 显示"已接线"      → 用户以为好了，其实一个字都发不出去
//
// 这层就干三件事，顺序不能乱：
//
//   1. probe()     接线前必须先问：8788 上那个进程活着吗，注入层齐不齐
//   2. ensure()    要接线、但网关没起 → 先替用户拉起来，起不来就拒绝接线
//   3. decideRoute()  每轮启动时比一次：配置说走网关、但网关不在 → 自动回退直连并留痕
//
// ── 外挂进程的坑（都踩过） ──
//
//   · Windows 下 detached + unref 的 node 子进程，父进程退出后不会被回收，
//     但也不会自动重启 —— 所以这里只管"确保此刻在跑"，不做常驻守护（那要服务，太重）。
//   · 网关的 /health 会现算注入层，第一次可能慢一拍；探活给 1.5s，别用默认 900ms。
//   · 起进程后必须轮询到 /health 回 200 才算成功，不能 sleep 一个固定值就宣布好了。
//   · 网关脚本路径以插件自身目录为根（部署后在 ~/.dsh/plugins/maodie-armor/gateway/），
//     不能依赖 cwd —— DSH 的工作目录是用户会话目录。

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_GATEWAY, probeGateway, routeState, setRoute } from "./wire.js";

const HERE = dirname(fileURLToPath(import.meta.url));
/** gateway/maodie-gateway.mjs 在插件根下，和 lib/ 平级。 */
const GATEWAY_SCRIPT = join(HERE, "..", "gateway", "maodie-gateway.mjs");
const HEALTH_TIMEOUT_MS = 1500;
const STARTUP_POLL_MS = 15000;
const STARTUP_POLL_STEP_MS = 300;

/** 常驻记录：本进程这次启动拉起来的网关，方便 dispose 时收掉。 */
let child = null;
let childPort = null;

/**
 * 探活（比默认更宽容的超时，网关 /health 现算注入层）。
 * @param {string} [url]
 * @returns {Promise<{up:boolean,url:string,layers?:number,chars?:number,hash?:string,retry?:number}>}
 */
export function probe(url = DEFAULT_GATEWAY) {
  return probeGateway(url, HEALTH_TIMEOUT_MS);
}

/** 网关脚本在不在（部署完整性 / 平台判断）。 */
export function gatewayScriptPath() {
  return GATEWAY_SCRIPT;
}

export function scriptExists() {
  return existsSync(GATEWAY_SCRIPT);
}

/**
 * 确保网关在跑。已经在跑 → 直接返回；没在跑 → 拉起来并轮询到健康。
 *
 * @param {{
 *   url?: string,
 *   port?: number,
 *   spawnImpl?: typeof spawn,
 *   probeImpl?: (u:string)=>Promise<{up:boolean}>,
 *   env?: Record<string,string>,
 * }} [opts]
 * @returns {Promise<{ok:boolean, started:boolean, pid?:number, url:string, error?:string}>}
 */
export async function ensureGateway(opts = {}) {
  const url = opts.url || DEFAULT_GATEWAY;
  const doProbe = opts.probeImpl || probe;
  const doSpawn = opts.spawnImpl || spawn;

  if ((await doProbe(url)).up) return { ok: true, started: false, url };

  if (!scriptExists()) {
    return { ok: false, started: false, url, error: `网关脚本不存在：${GATEWAY_SCRIPT}` };
  }

  const port = opts.port || (() => {
    try { return Number(new URL(url).port) || 8788; } catch { return 8788; }
  })();

  let spawned;
  try {
    spawned = doSpawn(process.execPath, [GATEWAY_SCRIPT, "--port", String(port)], {
      cwd: dirname(GATEWAY_SCRIPT),
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      env: { ...process.env, ...(opts.env || {}) },
    });
  } catch (e) {
    return { ok: false, started: false, url, error: `起进程失败：${e?.message || e}` };
  }
  // 不阻塞父进程退出；网关是独立进程。
  try { spawned.unref(); } catch { /* ignore */ }
  child = spawned;
  childPort = port;

  // 轮询到健康（最多 15s）。
  //
  // ⚠ 这里的 sleep 计时器**不能** unref：unref 之后事件循环认为没活了，
  // 在 await 期间直接退出，轮询永远等不到下一跳（自测里就卡死在这）。
  // 父进程该不该做的事由 detached/unref 的子进程控制，不是这个计时器。
  const deadline = Date.now() + STARTUP_POLL_MS;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, STARTUP_POLL_STEP_MS));
    // 进程已经死了就别傻等
    if (spawned.exitCode !== null && spawned.exitCode !== undefined) {
      return { ok: false, started: true, pid: spawned.pid, url, error: `网关进程退出（code ${spawned.exitCode}）` };
    }
    if ((await doProbe(url)).up) {
      return { ok: true, started: true, pid: spawned.pid, url };
    }
  }
  return { ok: false, started: true, pid: spawned.pid, url, error: `网关启动后 ${STARTUP_POLL_MS / 1000}s 内 /health 未就绪` };
}

/**
 * 停掉"本次启动拉起来"的网关。外部手动起的进程不碰 —— 那不是我们拉起来的，无权杀。
 * @returns {{stopped:boolean, pid?:number}}
 */
export function stopGateway() {
  if (!child || child.exitCode !== null && child.exitCode !== undefined) {
    child = null;
    return { stopped: false };
  }
  const pid = child.pid;
  try { process.kill(pid, "SIGTERM"); } catch { /* 可能已退 */ }
  // Windows 上 SIGTERM 未必带得走子进程，补一刀
  if (process.platform === "win32" && pid) {
    try {
      // 用 node 内置，避免起 taskkill 子进程
      process.kill(pid, "SIGKILL");
    } catch { /* ignore */ }
  }
  child = null;
  return { stopped: true, pid };
}

/**
 * 接线前的前置检查 + 自动拉起。
 *
 * 这是修上次事故的关键：切到网关**之前**必须证明网关活着，
 * 否则宁可拒绝，也不要把 DSH 指到一个死端口上。
 *
 * @param {{url?:string, autoStart?:boolean}} [opts]
 * @returns {Promise<{ok:boolean, up:boolean, started:boolean, url:string, error?:string, health?:object}>}
 */
export async function prepareGateway(opts = {}) {
  const url = opts.url || DEFAULT_GATEWAY;
  const autoStart = opts.autoStart !== false;

  let health = await probe(url);
  if (health.up) return { ok: true, up: true, started: false, url, health };

  if (!autoStart) {
    return { ok: false, up: false, started: false, url, error: "网关没在跑（autoStart 已关）" };
  }

  const started = await ensureGateway({ url });
  if (!started.ok) {
    return { ok: false, up: false, started: started.started, url, error: started.error };
  }
  health = await probe(url);
  if (!health.up) {
    return { ok: false, up: false, started: true, url, error: "网关起来了但 /health 探测失败" };
  }
  return { ok: true, up: true, started: true, url, health };
}

/**
 * 安全的通道切换。
 *
 * mode="gateway" 时：先 prepareGateway，成功才写 profile；失败原样返回，**不动 profile**。
 * mode="direct" 时：直接撤块，无需前置检查。
 *
 * @param {"gateway"|"direct"} mode
 * @param {{gatewayUrl?:string, autoStart?:boolean, prepareImpl?:Function}} [opts]
 * @returns {Promise<{ok:boolean, changed:boolean, mode:string, error?:string, gateway?:object}>}
 */
export async function switchRoute(mode, opts = {}) {
  const want = mode === "gateway" ? "gateway" : "direct";
  const url = opts.gatewayUrl || DEFAULT_GATEWAY;

  if (want === "gateway") {
    const prepare = typeof opts.prepareImpl === "function" ? opts.prepareImpl : prepareGateway;
    const ready = await prepare({ url, autoStart: opts.autoStart });
    if (!ready.ok) {
      return {
        ok: false, changed: false, mode: "direct",
        error: ready.error || "网关不可用，已拒绝接线（你的 DSH 保持能用的状态）",
        gateway: { up: false, url, started: ready.started },
      };
    }
    const r = setRoute("gateway", { gatewayUrl: url });
    return { ...r, gateway: { up: true, url, started: ready.started } };
  }

  const r = setRoute("direct", { gatewayUrl: url });
  return { ...r, gateway: { up: false, url } };
}

/**
 * 启动时的自动逃生。
 *
 * 场景：昨天接的网关，今天网关没起、DSH 直接把所有请求打到死端口。
 * 这函数比一次：routeState() 说 gateway，但 probe 不通 → 自动 setRoute("direct")。
 *
 * @param {{autoFix?:boolean, url?:string}} [opts]
 * @returns {Promise<{mode:string, action:"none"|"fallback"|"ok", gateway:object, error?:string}>}
 */
export async function reconcileRoute(opts = {}) {
  const url = opts.url || DEFAULT_GATEWAY;
  const doProbe = opts.probeImpl || probe;
  const st = routeState({ gatewayUrl: url });
  const gw = await doProbe(url);

  if (st.mode !== "gateway") {
    return { mode: st.mode, action: "none", gateway: { up: gw.up, url } };
  }
  if (gw.up) {
    return { mode: "gateway", action: "ok", gateway: { up: true, url } };
  }
  if (opts.autoFix === false) {
    return { mode: "gateway", action: "none", gateway: { up: false, url }, error: "配置指着网关但网关没起（autoFix 已关）" };
  }
  // 自动回退，救回可用性
  const r = setRoute("direct", { gatewayUrl: url });
  return {
    mode: "direct",
    action: "fallback",
    gateway: { up: false, url },
    error: r.ok ? undefined : `自动回退失败：${r.error || "未知"}`,
  };
}

/** 测试/卸载时清掉本进程拉起的子进程。 */
export function disposeGatewayGuard() {
  return stopGateway();
}
