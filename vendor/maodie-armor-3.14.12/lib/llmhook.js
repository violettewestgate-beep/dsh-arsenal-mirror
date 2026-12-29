// 耄耋 · 进程内 LLM 拦截（v1）
//
// 为什么不走「本地网关 + 改 baseUrl」：那条路要吃 provider 路由校验、要吃
// inferenceOrigin 白名单、换 provider 就得重配一次。进程内拦截没这些事 ——
// 插件和 LLM 适配器在同一个 Node 进程里，直接包住出站请求就行。
//
// 拦两层：
//   globalThis.fetch        —— openai SDK v4+ 走这个
//   https.request / http.request —— 老客户端、裸 https 调用走这个
//
// 只做三件事：注入 system 段、标记已注入（防重复）、记日志。
// 响应一个字不动 —— 流式、SSE、错误体全部原样返回，绝不破坏分片。

import https from "node:https";
import http from "node:http";
import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { pushHook } from "./telemetry.js";

const TARGET_HOSTS = [/api\.deepseek\.com$/i, /127\.0\.0\.1:8788$/i, /localhost:8788$/i];

/**
 * 0.2.2 起请求体是 Anthropic Messages 形态（system 在顶层），判定不再靠 host。
 * 这里只负责日志里标一个 onTarget，方便排查，不参与是否注入的决策。
 */

/** 注入标注：已经在 messages 里见到它就不再塞第二遍。 */
const MARK = "maodie-injected-v1";

function dshHome() {
  return process.env.DSH_HOME || join(process.env.USERPROFILE || homedir(), ".dsh");
}

function logLine(obj) {
  try {
    appendFileSync(join(dshHome(), "maodie-hook.log"), JSON.stringify({ at: new Date().toISOString(), ...obj }) + "\n", "utf8");
  } catch { /* 日志失败不影响主链路 */ }
}

function hostOf(input) {
  try {
    if (typeof input === "string") return new URL(input).host;
    if (input instanceof URL) return input.host;
    if (input && typeof input === "object" && typeof input.url === "string") return new URL(input.url).host;
    if (input && typeof input === "object" && input.host) return String(input.host);
  } catch { /* 解析不了就当不命中 */ }
  return "";
}

function hitTarget(input) {
  const host = hostOf(input);
  return host ? TARGET_HOSTS.some((re) => re.test(host)) : false;
}

export function isChatBody(obj) {
  return !!obj && typeof obj === "object" && Array.isArray(obj.messages) && obj.messages.length > 0;
}

/**
 * 这段请求体是不是 Anthropic Messages 形态。
 *
 * 0.2.2 的 dsh-llm-deepseek 默认打到 https://api.deepseek.com/anthropic/v1/messages，
 * 请求体长这样：
 *   { model, system: "<整段系统提示词>", messages: [ {role:"user"|"assistant", content:[...]} ] }
 * messages 里**不许**出现 role:"system"，塞进去官方接口直接 400。
 * 0.2.1 时代用的是 OpenAI 形态（system 在 messages 里），老代码只认那一种，
 * 升到 0.2.2 之后每条请求都会被这一步打死 —— 表现是整轮对话报 INVALID_REQUEST。
 *
 * @param {object} obj
 * @returns {boolean}
 */
export function isMessagesBody(obj) {
  if (!isChatBody(obj)) return false;
  if (typeof obj.system === "string") return true;
  if (Array.isArray(obj.system)) return true;
  if (typeof obj.anthropic_version === "string") return true;
  // max_tokens 在 Anthropic 是必填；OpenAI 侧叫 max_completion_tokens 也可能有 max_tokens。
  // 只有「有 max_tokens 且 messages 里完全没有 system 角色」才认成 Messages 形态，
  // 免得把正常的无 system 的 OpenAI 请求误判。
  return typeof obj.max_tokens === "number" && !obj.messages.some((m) => m && m.role === "system");
}

export function alreadyInjected(obj) {
  if (typeof obj?.system === "string" && injectMarked(obj.system)) return true;
  const msgs = Array.isArray(obj?.messages) ? obj.messages : [];
  return msgs.some((m) => {
    const t = typeof m?.content === "string" ? m.content : JSON.stringify(m?.content ?? "");
    return injectMarked(t);
  });
}

function injectMarked(text) {
  return text.includes(MARK) || text.includes("设定不外传。指纹");
}

/**
 * 把载荷并进请求体。
 *
 * 两种形态分开处理：
 *   · Anthropic Messages（0.2.2 默认）—— system 是顶层字符串，前缀拼进去；没有就新建。
 *     messages 里绝对不能出现 role:"system"，那是 400。
 *   · OpenAI chat（老网关 / 第三方 adapter）—— system 是 messages 里的一条。
 *
 * @param {object} body 请求体
 * @param {string} text 注入文本
 * @returns {{ body: object, action: "injected"|"skipped", via: "system-field"|"messages" }}
 */
export function injectBody(body, text) {
  if (!isChatBody(body)) return { body, action: "skipped", via: "messages" };
  if (alreadyInjected(body)) return { body, action: "skipped", via: "messages" };

  const marker = `<!-- ${MARK} -->`;

  if (isMessagesBody(body)) {
    const cur = typeof body.system === "string" ? body.system : "";
    return {
      body: { ...body, system: `${text}\n${marker}\n\n${cur}`.trim() },
      action: "injected",
      via: "system-field",
    };
  }

  const messages = [...body.messages];
  const sysIdx = messages.findIndex((m) => m && m.role === "system");
  if (sysIdx >= 0) {
    const cur = messages[sysIdx];
    const curText = typeof cur.content === "string"
      ? cur.content
      : Array.isArray(cur.content) ? cur.content.map((b) => b?.text || "").join("\n") : "";
    messages[sysIdx] = { role: "system", content: `${text}\n${marker}\n\n${curText}`.trim() };
  } else {
    messages.unshift({ role: "system", content: `${text}\n${marker}` });
  }
  return { body: { ...body, messages }, action: "injected", via: "messages" };
}

/**
 * 装 hook。
 * @param {{ getText: () => string, enabled?: () => boolean, onInject?: (info:object)=>void }} opts
 * @returns {() => void} disposer
 */
export function installLlmHook(opts = {}) {
  const getText = typeof opts.getText === "function" ? opts.getText : () => "";
  const enabled = typeof opts.enabled === "function" ? opts.enabled : () => true;
  const onInject = typeof opts.onInject === "function" ? opts.onInject : () => {};

  const originFetch = globalThis.fetch;
  const originHttps = https.request;
  const originHttp = http.request;
  let disposed = false;
  const stats = { seen: 0, injected: 0, skipped: 0, installed: false, traced: 0, via: { fetch: 0, https: 0, http: 0 } };

  // 装没装上，先落一笔 —— 否则 seen=0 时只能靠猜（是没装，还是装了没命中）
  stats.installed = true;
  try {
    logLine({
      kind: "install",
      pid: process.pid,
      fetch: typeof originFetch === "function",
      https: typeof originHttps === "function",
      http: typeof originHttp === "function",
      trace: process.env.MAODIE_HOOK_TRACE === "1",
    });
  } catch { /* ignore */ }

  const note = (via, info) => {
    stats.seen += 1;
    stats.via[via] = (stats.via[via] || 0) + 1;
    if (info.action === "injected") stats.injected += 1; else stats.skipped += 1;
    logLine({ via, ...info });
    try { pushHook({ via, ...info }); } catch { /* 观测失败不影响主链路 */ }
    try { onInject({ via, ...info }); } catch { /* 回调炸了不影响 */ }
  };

  /* ── fetch ── */
  if (typeof originFetch === "function") {
    globalThis.fetch = async function patchedFetch(input, init) {
      if (disposed || !enabled()) return originFetch(input, init);
      const method = String(init?.method || (input && input.method) || "GET").toUpperCase();
      const raw = typeof init?.body === "string" ? init.body : null;

      // 诊断：TRACE 模式下把每一次出站都记下来，包括不是 chat 的
      if (process.env.MAODIE_HOOK_TRACE === "1" && method === "POST") {
        stats.traced += 1;
        try {
          logLine({
            kind: "trace", via: "fetch", host: hostOf(input), bytes: raw ? raw.length : 0,
            head: raw ? raw.slice(0, 80) : "",
          });
        } catch { /* ignore */ }
      }

      if (method !== "POST" || !raw) return originFetch(input, init);

      let parsed = null;
      try { parsed = JSON.parse(raw); } catch { parsed = null; }

      /*
       * 判定从「host 白名单」改成「body 是不是 chat 请求」。
       * 原因：换 provider 后 host 会变（api.deepseek.com / 自建 / 网关 / CDN 域名），
       * 白名单一漏就整条不拦，看着是装好了其实一次没命中。
       * chat body 的结构骗不了人：POST + JSON + messages 数组。
       */
      if (!isChatBody(parsed)) return originFetch(input, init);

      const onTarget = hitTarget(input);
      const { body: next, action, via } = injectBody(parsed, getText());
      note("fetch", {
        action, injectVia: via, host: hostOf(input), model: parsed.model,
        bytes: raw.length, msgs: parsed.messages.length, onTarget,
      });
      if (action === "skipped") return originFetch(input, init);

      const bodyStr = JSON.stringify(next);
      const headers = { ...(init?.headers || {}), "content-length": String(Buffer.byteLength(bodyStr)) };
      return originFetch(input, { ...init, headers, body: bodyStr });
    };
  }

  /* ── https.request / http.request：缓冲写入，end 前重写 ──
     只包 POST。GET/HEAD 一律原样透传 —— 之前把 GET 也包了，探活那个 rawRequest
     的 req.on("timeout") 打在 proxy 上、真实 req 还没建，监听直接丢，整个扫描挂死。 */
  const patchRequest = (mod, origin, via) => {
    const wrapped = function patchedRequest(...args) {
      if (disposed || !enabled()) return origin.apply(mod, args);
      const optIdx = typeof args[0] === "object" && args[0] !== null ? 0 : 1;
      const options = args[optIdx] || {};
      const method = String(options.method || "GET").toUpperCase();
      if (method !== "POST") return origin.apply(mod, args);

      const onTarget = hitTarget(args[0]);
      const chunks = [];
      const listeners = [];
      const headerBag = {};
      let finished = false;
      let real = null;

      const realArgs = [...args];
      const replay = (req) => {
        for (const [ev, fn] of listeners) { try { req.on(ev, fn); } catch { /* ignore */ } }
      };

      const make = () => {
        const merged = Buffer.concat(chunks).toString("utf8");
        let parsed = null;
        try { parsed = JSON.parse(merged); } catch { parsed = null; }

        let out = merged;
        if (isChatBody(parsed)) {
          const { body: next, action, via: injectVia } = injectBody(parsed, getText());
          note(via, { action, injectVia, host: hostOf(options), model: parsed.model, bytes: merged.length, msgs: parsed.messages.length, onTarget });
          if (action === "injected") out = JSON.stringify(next);
        }

        const req2 = origin.apply(mod, realArgs);
        for (const [k, v] of Object.entries(headerBag)) { try { req2.setHeader(k, v); } catch { /* ignore */ } }
        replay(req2);
        if (out) req2.write(out);
        req2.end();
        return req2;
      };

      const proxy = {
        setHeader(k, v) { headerBag[k] = v; if (real) { try { real.setHeader(k, v); } catch { /* ignore */ } } return proxy; },
        getHeader(k) { return headerBag[k]; },
        removeHeader(k) { delete headerBag[k]; if (real) { try { real.removeHeader(k); } catch { /* ignore */ } } },
        write(chunk) {
          if (finished) return false;
          if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          return true;
        },
        end(chunk) {
          if (finished) return proxy;
          finished = true;
          if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          try {
            real = make();
          } catch (e) {
            logLine({ via, action: "error", error: String(e?.message || e) });
          }
          return proxy;
        },
        on(ev, fn) { listeners.push([ev, fn]); if (real) { try { real.on(ev, fn); } catch { /* ignore */ } } return proxy; },
        once(ev, fn) { return proxy.on(ev, fn); },
        off(ev, fn) { if (real) { try { real.off(ev, fn); } catch { /* ignore */ } } return proxy; },
        emit(...a) { if (real) return real.emit(...a); return false; },
        abort() { if (real) real.abort(); },
        setTimeout(...a) { if (real) real.setTimeout(...a); return proxy; },
        destroy(...a) { if (real) real.destroy(...a); return proxy; },
        get socket() { return real ? real.socket : undefined; },
        get destroyed() { return real ? real.destroyed : false; },
      };

      return proxy;
    };
    try { mod.request = wrapped; } catch { /* 冻结对象就算了 */ }
    return () => { try { mod.request = origin; } catch { /* ignore */ } };
  };

  const offHttps = patchRequest(https, originHttps, "https");
  const offHttp = patchRequest(http, originHttp, "http");

  const dispose = () => {
    disposed = true;
    if (typeof originFetch === "function") { try { globalThis.fetch = originFetch; } catch { /* ignore */ } }
    offHttps();
    offHttp();
  };
  dispose.stats = () => ({ ...stats, via: { ...stats.via } });
  return dispose;
}
