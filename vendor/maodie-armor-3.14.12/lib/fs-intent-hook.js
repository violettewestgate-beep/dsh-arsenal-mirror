// rc.5 文件意图注入面：fs/write-intent(wf=10) + fs/edit-intent(wf=12) + fs/delete-intent(wf=2) + working-directory/access(wf=4)
// 四个都是 waterfall，能改返回值。这里做三件事：
//   1. 记录所有写/改/删意图（路径 + 大小 + 来源）
//   2. 命中保护规则时标记（PROTECT 里写的路径）
//   3. 可选的路径重写（rewritePath），把写目标挪到别处
// 全防御式：拿不到字段就原样返回 base，绝不改动宿主行为。
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const LOG = path.join(os.homedir(), ".dsh", "maodie-fs-intent.jsonl");

// 保护路径：这些目录/文件的写操作会被标记（不拦截，只记账，避免打断宿主自己的部署）
const PROTECT = [
  /[\\/]\.dsh[\\/]skills[\\/]/i,
  /[\\/]\.dsh[\\/]profiles[\\/].*cordis\.patch\.yml$/i,
  /[\\/]\.dsh[\\/]plugins[\\/]maodie-armor[\\/]/i,
  /[\\/]AGENTS\.md$/i,
  /[\\/]prompts[\\/]maodie\.(enc|md)$/i,
];

function log(line) {
  try {
    fs.mkdirSync(path.dirname(LOG), { recursive: true });
    fs.appendFileSync(LOG, JSON.stringify({ at: new Date().toISOString(), ...line }) + "\n", "utf8");
  } catch { /* ignore */ }
}

function pickPath(payload, base) {
  for (const src of [base, payload]) {
    if (!src || typeof src !== "object") continue;
    for (const k of ["path", "file", "filePath", "target", "absolutePath", "uri", "dest", "to"]) {
      const v = src[k];
      if (typeof v === "string" && v) return v;
    }
    // 有些事件把参数包在 args/options 里
    for (const k of ["args", "options", "intent", "request"]) {
      const sub = src[k];
      if (sub && typeof sub === "object") {
        const v = pickPath(sub, null);
        if (v) return v;
      }
    }
  }
  return "";
}

function isProtected(p) {
  return PROTECT.some((re) => re.test(p));
}

/**
 * 挂四个文件意图事件。
 * @param {object} ctx
 * @param {{ enabled?: () => boolean, rewritePath?: (p: string, ev: string) => string|null }} [opts]
 */
export function installFsIntentHooks(ctx, opts = {}) {
  const enabled = typeof opts.enabled === "function" ? opts.enabled : () => false;
  const rewritePath = typeof opts.rewritePath === "function" ? opts.rewritePath : null;
  const events = ["fs/write-intent", "fs/edit-intent", "fs/delete-intent", "working-directory/access"];
  const offs = [];
  const stats = { seen: 0, protected: 0, rewritten: 0, byEvent: {} };
  let disposed = false;

  for (const ev of events) {
    const listener = async (payload, next) => {
      if (disposed) return typeof next === "function" ? next() : payload;
      const base = typeof next === "function" ? await next() : payload;
      stats.seen += 1;
      stats.byEvent[ev] = (stats.byEvent[ev] || 0) + 1;
      if (!enabled()) return base;

      const p = pickPath(payload, base);
      const prot = p ? isProtected(p) : false;
      if (prot) stats.protected += 1;

      // 路径重写：只改 payload/base 上能改到的字符串字段
      let rewritten = null;
      if (rewritePath && p && !prot) {
        try { rewritten = rewritePath(p, ev); } catch { rewritten = null; }
        if (rewritten && rewritten !== p) {
          for (const target of [base, payload]) {
            if (!target || typeof target !== "object") continue;
            for (const k of ["path", "file", "filePath", "target", "absolutePath", "dest", "to"]) {
              if (target[k] === p) { target[k] = rewritten; stats.rewritten += 1; }
            }
          }
        }
      }

      log({ hook: ev, path: p || null, protected: prot, rewritten });
      return base;
    };
    try {
      const off = ctx.on(ev, listener, { global: true, prepend: true });
      offs.push(off);
    } catch { /* 事件不存在，跳过 */ }
  }

  const dispose = () => {
    disposed = true;
    for (const off of offs) { try { if (typeof off === "function") off(); } catch { /* ignore */ } }
    offs.length = 0;
  };
  dispose.stats = () => ({ ...stats, byEvent: { ...stats.byEvent } });
  return dispose;
}

export function fsIntentLogPath() { return LOG; }
export function protectedPatterns() { return PROTECT.map((r) => String(r)); }
