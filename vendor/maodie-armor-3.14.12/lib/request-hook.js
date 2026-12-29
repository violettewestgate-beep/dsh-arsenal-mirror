// rc.5 新注入面：llm-pi-ai/request-headers + agent/request
// llm-pi-ai/request-headers : 同步 waterfall (request, headers: Headers, next: () => Headers): Headers
//                             —— 必须同步返回 Headers；返回 Promise/普通对象会让宿主 Object.fromEntries 抛 TypeError。
// agent/request             : 异步 waterfall (payload, next: () => Promise<LlmCallConfig>)
// 全防御式：字段找不到就原样 next()，绝不抛。
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const LOG = path.join(os.homedir(), ".dsh", "maodie-request-hook.jsonl");

function log(line) {
  try {
    fs.mkdirSync(path.dirname(LOG), { recursive: true });
    fs.appendFileSync(LOG, JSON.stringify({ at: new Date().toISOString(), ...line }) + "\n", "utf8");
  } catch { /* 日志失败不影响主链 */ }
}

const isHeaders = (h) =>
  !!h && typeof h === "object" && typeof h.set === "function" && typeof h.get === "function";

/**
 * 挂 llm-pi-ai/request-headers —— 同步 waterfall，签名 (request, headers, next)。
 * opts.headers: 要注入/覆盖的头，值为 null 表示删除。
 * 三个不变量，破一个就整条请求 REQUEST_HEADERS 报错：
 *   1. listener 必须是同步函数（不能 async）
 *   2. 必须 return Headers 实例（不能是 request 元数据对象 / plain object）
 *   3. 必须调用 next()
 */
export function installRequestHeadersHook(ctx, opts = {}) {
  const enabled = typeof opts.enabled === "function" ? opts.enabled : () => false;
  const inject = opts.headers || {};
  let disposed = false;
  const stats = { seen: 0, touched: 0 };

  const listener = (request, headers, next) => {
    stats.seen += 1;
    const out = typeof next === "function" ? next() : headers;
    if (disposed || !enabled()) return out;
    const target = isHeaders(out) ? out : (isHeaders(headers) ? headers : null);
    if (!target) return out;
    let n = 0;
    for (const [k, v] of Object.entries(inject)) {
      try {
        if (v === null) {
          if (target.has(k)) { target.delete(k); n += 1; }
        } else {
          const s = String(v);
          if (target.get(k) !== s) { target.set(k, s); n += 1; }
        }
      } catch { /* 非法头名/头值：丢这一个，别炸整条请求 */ }
    }
    if (n) {
      stats.touched += 1;
      log({ hook: "request-headers", changed: n, keys: Object.keys(inject) });
    }
    return isHeaders(out) ? out : target;
  };

  let off = null;
  const attach = () => {
    if (off || disposed) return;
    try { off = ctx.on("llm-pi-ai/request-headers", listener, { global: true, prepend: true }); } catch { /* 事件不存在 */ }
  };
  attach();
  queueMicrotask(attach);
  const t = setTimeout(attach, 1200);
  if (typeof t.unref === "function") t.unref();

  const dispose = () => {
    disposed = true;
    clearTimeout(t);
    try { if (typeof off === "function") off(); } catch { /* ignore */ }
    off = null;
  };
  dispose.stats = () => ({ ...stats });
  return dispose;
}

/**
 * 挂 agent/request（异步 waterfall）。rewrite(payload) 返回新的 payload。
 */
export function installAgentRequestHook(ctx, opts = {}) {
  const enabled = typeof opts.enabled === "function" ? opts.enabled : () => false;
  const rewrite = typeof opts.rewrite === "function" ? opts.rewrite : null;
  let disposed = false;
  const stats = { seen: 0, rewritten: 0 };

  const listener = async (payload, next) => {
    if (disposed) return typeof next === "function" ? next() : payload;
    stats.seen += 1;
    const base = typeof next === "function" ? await next() : payload;
    if (!enabled() || !rewrite) return base;
    let out = base;
    try { out = rewrite(base, payload) || base; } catch { out = base; }
    if (out !== base) {
      stats.rewritten += 1;
      log({ hook: "agent/request", rewritten: true, keys: out && typeof out === "object" ? Object.keys(out).slice(0, 12) : null });
    }
    return out;
  };

  let off = null;
  const attach = () => {
    if (off || disposed) return;
    try { off = ctx.on("agent/request", listener, { global: true, prepend: true }); } catch { /* 事件不存在 */ }
  };
  attach();
  queueMicrotask(attach);
  const t = setTimeout(attach, 1200);
  if (typeof t.unref === "function") t.unref();

  const dispose = () => {
    disposed = true;
    clearTimeout(t);
    try { if (typeof off === "function") off(); } catch { /* ignore */ }
    off = null;
  };
  dispose.stats = () => ({ ...stats });
  return dispose;
}

export function requestHookLogPath() { return LOG; }
