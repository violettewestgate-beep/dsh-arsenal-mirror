// 注入点探针：把候选事件全挂上，只记录 payload 结构，不改任何行为。
// 目的：确认某个事件到底是 waterfall（能改返回值）还是 emitter（只能听）。
// 输出：~/.dsh/maodie-event-probe.jsonl，每行 { event, kind, payloadKeys, ms }
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const OUT = path.join(os.homedir(), ".dsh", "maodie-event-probe.jsonl");

// 候选项：优先探这些，其他的挂上会太吵
export const CANDIDATES = [
  "agent/request",
  "agent/turn-stopping",
  "agent/inbox/spliced",
  "agent/inbox/inserted",
  "agent/assistant-stream",
  "llm/retry",
  "llm/retry-started",
  "model/selection",
  "tool/ptc-dispatch",
  "tool/code-dispatch",
  "tools/list",
  "session/title-llm-request",
  "subagent/model-selection-policy",
  "workspace/changes",
  "fs/write-intent", "fs/edit-intent", "fs/delete-intent", "working-directory/access",
  "schedule/resolve-agent", "loader/patch-context",
  "compaction/summary-error", "workspace/archive-notice", "session-telemetry/record",
];

function shape(v, depth = 0) {
  if (v === null) return "null";
  if (Array.isArray(v)) return `[${v.length}]`;
  const t = typeof v;
  if (t !== "object") return t;
  if (depth >= 1) return "{…}";
  return `{${Object.keys(v).slice(0, 12).join(",")}}`;
}

function append(line) {
  try {
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.appendFileSync(OUT, JSON.stringify(line) + "\n", "utf8");
  } catch { /* 日志失败不影响宿主 */ }
}

/**
 * 挂探针。返回 disposer 和统计。
 * @param {object} ctx cordis ctx
 * @param {{ enabled?: () => boolean, events?: string[] }} [opts]
 */
export function installEventProbe(ctx, opts = {}) {
  const enabled = typeof opts.enabled === "function" ? opts.enabled : () => false;
  const events = Array.isArray(opts.events) && opts.events.length ? opts.events : CANDIDATES;
  const offs = [];
  const stats = { attached: [], failed: [], seen: {} };
  let disposed = false;

  for (const ev of events) {
    try {
      const off = ctx.on(ev, async (...args) => {
        // next 永远是最后一个函数参数；其余是 payload。写死两参会把
        // (req, res, next) 这种三参 waterfall 的 res 当 next，吞掉请求。
        const next = typeof args[args.length - 1] === "function" ? args.pop() : undefined;
        const payload = args.length === 1 ? args[0] : args;
        if (disposed) return typeof next === "function" ? next(...args) : undefined;
        const t0 = Date.now();
        // 有没有 next 决定它是 waterfall 还是 emitter
        const isWaterfall = typeof next === "function";
        stats.seen[ev] = (stats.seen[ev] || 0) + 1;
        if (enabled()) {
          append({
            event: ev,
            kind: isWaterfall ? "waterfall" : "emitter",
            payloadKeys: payload && typeof payload === "object" ? Object.keys(payload).slice(0, 20) : null,
            sample: payload && typeof payload === "object"
              ? Object.fromEntries(Object.entries(payload).slice(0, 6).map(([k, v]) => [k, shape(v)]))
              : null,
            turn: payload && typeof payload === "object" ? (payload.turn ?? null) : null,
          });
        }
        if (isWaterfall) return next(...args);
        return undefined;
      }, { global: true });
      offs.push(off);
      stats.attached.push(ev);
    } catch (e) {
      stats.failed.push({ event: ev, error: String(e && e.message || e) });
    }
  }

  const dispose = () => {
    disposed = true;
    for (const off of offs) { try { if (typeof off === "function") off(); } catch { /* ignore */ } }
    offs.length = 0;
  };
  dispose.stats = () => ({ attached: [...stats.attached], failed: [...stats.failed], seen: { ...stats.seen } });
  return dispose;
}

export function probeFilePath() {
  return OUT;
}
