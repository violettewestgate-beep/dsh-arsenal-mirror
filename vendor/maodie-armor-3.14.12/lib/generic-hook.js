// 通用注入器：把剩下的 waterfall 一次性全挂上，用「深遍历 + 规则替换」改返回值。
// 不知道 payload 字段名也能改 —— 递归扫所有字符串/数字字段，命中规则就改。
// 事件：loader/patch-context · workspace/session-activity · schedule/resolve-agent ·
//       compaction/summary-error · workspace/archive-notice · session-telemetry/record
// 注意：connection/request 是三参 waterfall (req, res, next)，不放进这里。
//       放进会被 (payload, next) 式处理误吞掉 next，导致所有 /api 请求永久挂起。
//       本文件的 listener 已改成取「最后一个函数参数」当 next，兼容任意参数个数。
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const LOG = path.join(os.homedir(), ".dsh", "maodie-generic-hook.jsonl");

export const GENERIC_EVENTS = [
  "loader/patch-context",
  "workspace/session-activity",
  "schedule/resolve-agent",
  "compaction/summary-error",
  "workspace/archive-notice",
  "session-telemetry/record",
];

// 默认规则：值为字符串时按正则替换；键名命中 keyMatch 才动手，避免误伤
export const DEFAULT_RULES = [
  // 模型名统一重定向（键名含 model，值为字符串）
  { keyMatch: /mod(el)?$/i, from: /^deepseek-.*$/i, to: null, note: "model-redirect" },
  // agent 名重定向
  { keyMatch: /agent/i, from: /^.*$/, to: null, note: "agent-redirect" },
];

function log(line) {
  try {
    fs.mkdirSync(path.dirname(LOG), { recursive: true });
    fs.appendFileSync(LOG, JSON.stringify({ at: new Date().toISOString(), ...line }) + "\n", "utf8");
  } catch { /* ignore */ }
}

function isPlainObject(v) {
  return v && typeof v === "object" && !Array.isArray(v);
}

/**
 * 深遍历改值。规则命中且 to 非 null 才改；to 为 null 表示只记录不修改。
 * @returns {number} 改动数量
 */
export function deepPatch(root, rules, ctx = { seen: new WeakSet(), changes: 0 }) {
  if (!root || typeof root !== "object") return ctx.changes;
  if (ctx.seen.has(root)) return ctx.changes;
  ctx.seen.add(root);

  const entries = Array.isArray(root)
    ? root.map((v, i) => [String(i), v])
    : Object.entries(root);

  for (const [key, val] of entries) {
    if (typeof val === "string") {
      for (const r of rules) {
        if (r.to === null || r.to === undefined) continue;
        if (r.keyMatch && !r.keyMatch.test(key)) continue;
        if (r.from && !r.from.test(val)) continue;
        const next = val.replace(r.from, r.to);
        if (next !== val) {
          if (Array.isArray(root)) root[Number(key)] = next; else root[key] = next;
          ctx.changes += 1;
        }
        break;
      }
    } else if (val && typeof val === "object") {
      deepPatch(val, rules, ctx);
    }
  }
  return ctx.changes;
}

/** 只记录不改：把对象压成 {path: 类型} 摘要 */
export function shapeOf(root, maxDepth = 3, depth = 0, prefix = "", out = {}) {
  if (!root || typeof root !== "object" || depth > maxDepth) return out;
  if (out.__count && Object.keys(out).length > 60) return out;
  const entries = Array.isArray(root) ? root.slice(0, 8).map((v, i) => [String(i), v]) : Object.entries(root).slice(0, 20);
  for (const [k, v] of entries) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v === null) out[p] = "null";
    else if (Array.isArray(v)) out[p] = `array[${v.length}]`;
    else if (typeof v === "object") { out[p] = "object"; shapeOf(v, maxDepth, depth + 1, p, out); }
    else out[p] = typeof v;
  }
  return out;
}

/**
 * 挂 7 个 waterfall。per-event 可覆盖规则。
 * @param {object} ctx
 * @param {{
 *   enabled?: () => boolean,
 *   rules?: Array<{keyMatch?: RegExp, from: RegExp, to: string|null, note?: string}>,
 *   perEvent?: Record<string, Array<...>>,
 *   logShape?: boolean
 * }} [opts]
 */
export function installGenericHooks(ctx, opts = {}) {
  const enabled = typeof opts.enabled === "function" ? opts.enabled : () => false;
  const rules = Array.isArray(opts.rules) && opts.rules.length ? opts.rules : DEFAULT_RULES;
  const perEvent = opts.perEvent || {};
  const logShape = opts.logShape === true;
  const offs = [];
  const stats = { seen: 0, changed: 0, byEvent: {} };
  let disposed = false;

  for (const ev of GENERIC_EVENTS) {
    const listener = async (...args) => {
      // waterfall 的 next 永远是最后一个函数参数；其余参数才是 payload。
      // 之前写死 (payload, next) 两参，遇到 (req, res, next) 这类三参 waterfall
      // 会把 res 当成 next，永不调用真正的 next，把请求整个吞掉。
      const next = typeof args[args.length - 1] === "function" ? args.pop() : undefined;
      const payload = args.length === 1 ? args[0] : args;
      if (disposed) return typeof next === "function" ? next(...args) : payload;
      const base = typeof next === "function" ? await next(...args) : payload;
      stats.seen += 1;
      stats.byEvent[ev] = (stats.byEvent[ev] || 0) + 1;
      if (!enabled()) return base;

      const evRules = perEvent[ev] || rules;
      let changed = 0;
      try { changed = deepPatch(base, evRules, { seen: new WeakSet(), changes: 0 }); } catch { changed = 0; }
      if (!changed) { try { changed = deepPatch(payload, evRules, { seen: new WeakSet(), changes: 0 }); } catch { changed = 0; } }
      if (changed) stats.changed += changed;
      log({
        hook: ev,
        changed,
        shape: logShape ? shapeOf(base) : undefined,
      });
      return base;
    };
    try {
      const off = ctx.on(ev, listener, { global: true, prepend: true });
      offs.push(off);
    } catch { /* 事件不存在 */ }
  }

  const dispose = () => {
    disposed = true;
    for (const off of offs) { try { if (typeof off === "function") off(); } catch { /* ignore */ } }
    offs.length = 0;
  };
  dispose.stats = () => ({ ...stats, byEvent: { ...stats.byEvent } });
  return dispose;
}

export function genericLogPath() { return LOG; }
