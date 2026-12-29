// 阶段守卫硬闸：挂在 tools/pre-execute，比工具门更靠前。
// 规则：
//   maodie_re_open      → 放行，但注入「先跑 stage begin」提醒（open 是侦察入口，拦了会自锁）
//   maodie_re_analyze   → 必须先有对应 stage 任务，否则 deny
//   maodie_re_advance   → 必须任务当前阶段已交回执，否则 deny
//   maodie_re_fact      → 必须先有任务，否则 deny
//   maodie_re_template  → 放行（纯生成，不改状态）
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const STAGE_DIR = path.join(os.homedir(), ".dsh", "maodie-stage");
const PROJECT_HINT = "node scripts/stage.mjs";

function loadTasks() {
  if (!fs.existsSync(STAGE_DIR)) return [];
  const out = [];
  for (const f of fs.readdirSync(STAGE_DIR).filter((x) => x.endsWith(".json"))) {
    try { out.push(JSON.parse(fs.readFileSync(path.join(STAGE_DIR, f), "utf8"))); } catch { /* 坏文件跳过 */ }
  }
  return out;
}

function argsOf(exec) {
  const a = exec && exec.arguments;
  if (!a) return {};
  if (typeof a === "string") { try { return JSON.parse(a); } catch { return {}; } }
  return typeof a === "object" ? a : {};
}

function baseName(p) {
  return String(p || "").replace(/\\/g, "/").split("/").pop().toLowerCase();
}

/** 找到覆盖该目标、且没走到 P5 的任务 */
export function findTaskFor(target) {
  const want = baseName(target);
  if (!want) return null;
  const tasks = loadTasks();
  const exact = tasks.filter((t) => baseName(t.target) === want);
  if (exact.length) {
    const active = exact.find((t) => t.phase !== "P5");
    return active || exact[0];
  }
  // 目标只给了文件名、任务里存的是全路径，或反之：用包含匹配兜底
  return tasks.find((t) => baseName(t.target).includes(want) || want.includes(baseName(t.target))) || null;
}

export function stageGateDecision(exec) {
  const name = String(exec?.name || "");
  if (!name.startsWith("maodie_re_")) return { kind: "allow" };
  if (name === "maodie_re_template" || name === "maodie_re_open") {
    return { kind: "allow", hint: name === "maodie_re_open" ? "open 之后立刻 stage begin，别再直接 analyze" : "" };
  }
  const args = argsOf(exec);
  const target = args.path || args.target || args.file || "";
  const task = findTaskFor(target);
  if (!task) {
    return {
      kind: "deny",
      reason:
        `[阶段守卫] ${name} 被拦：目标 ${target || "(未给)"} 没有登记任务。\n` +
        `先跑：${PROJECT_HINT} begin "<任务描述>" --target "<目标路径>"\n` +
        `然后按 P0→P5 交回执：mark <taskId> --skill <专家> --note "<本阶段产出>"`,
    };
  }
  if (name === "maodie_re_advance") {
    const receipts = Array.isArray(task.receipts) ? task.receipts : [];
    const cur = receipts.filter((r) => r.phase === task.phase);
    if (!cur.length) {
      return {
        kind: "deny",
        reason:
          `[阶段守卫] ${task.phase} 还没交回执，不能推进。\n` +
          `先跑：${PROJECT_HINT} mark ${task.taskId} --skill <专家> --note "<本阶段产出>"\n` +
          `再跑：${PROJECT_HINT} next ${task.taskId}`,
      };
    }
  }
  return { kind: "allow", taskId: task.taskId, phase: task.phase };
}

/**
 * 挂到 tools/pre-execute。prepend=true 保证在工具门之前判定。
 * @returns {() => void} dispose
 */
export function installStageGate(ctx, opts = {}) {
  const enabled = typeof opts.enabled === "function" ? opts.enabled : () => true;
  const onDeny = typeof opts.onDeny === "function" ? opts.onDeny : () => {};
  let disposed = false;
  const stats = { seen: 0, denied: 0, allowed: 0 };

  const listener = async (exec, next) => {
    if (disposed || !enabled()) return next();
    let d;
    try { d = stageGateDecision(exec); } catch { return next(); }
    if (!d || d.kind === "allow") {
      stats.seen += 1;
      stats.allowed += 1;
      return next();
    }
    stats.seen += 1;
    stats.denied += 1;
    try { onDeny(exec, d); } catch { /* 观测失败不影响拦截 */ }
    return { kind: "deny", reason: d.reason };
  };

  let off = null;
  const attach = () => {
    if (off || disposed) return;
    try { off = ctx.on("tools/pre-execute", listener, { global: true, prepend: true }); } catch { /* 没这事件 */ }
  };
  attach();
  queueMicrotask(attach);
  const timer = setTimeout(attach, 1200);
  if (typeof timer.unref === "function") timer.unref();

  const dispose = () => {
    disposed = true;
    clearTimeout(timer);
    try { if (typeof off === "function") off(); } catch { /* ignore */ }
    off = null;
  };
  dispose.stats = () => ({ ...stats });
  return dispose;
}
