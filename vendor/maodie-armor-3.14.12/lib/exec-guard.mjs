// 移植自 vendor/dsh-guard/core/skill-execution-guard.js 的看门狗语义。
// 上游三不：不执行工具、不改提示词、不开完成证书。这里只做「停止边界证据链检查」。
// capture() 派发前登记任务归属 → observe() 记录语义摘要 → review() 判定能不能收工。
import crypto from "node:crypto";

export const MAX_CORRECTIONS = 2;

const DIR_ONLY = /(?:list|ls|glob|发现目录|列目录|目录发现|discover)/i;
const FAIL_MARK = /(?:"?ok"?\s*:\s*false|"error"\s*:|command not found|not recognized|no such file|access is denied|permission denied|EACCES|EPERM|ENOENT|超时|timeout)/i;

function digest(v) {
  return crypto.createHash("sha256").update(String(v)).digest("hex").slice(0, 24);
}

export function fileKey(p) {
  if (typeof p !== "string" || !p) return "";
  return String(p).replace(/\\/g, "/").split("/").pop().toLowerCase();
}

export function createExecGuard({ taskText = "", targetFiles = [], maxCorrections = MAX_CORRECTIONS } = {}) {
  const taskId = digest(taskText);
  const targets = new Set(targetFiles.map(fileKey).filter(Boolean));
  const receipts = [];
  const corrections = [];
  let captured = null;

  function capture({ tool = "", args = {}, agent = null, task = taskId } = {}) {
    captured = {
      tool,
      args,
      agent,
      task,
      at: Date.now(),
      files: [args.path, args.file_path, args.filePath, args.filename].filter(Boolean).map(fileKey),
    };
    return captured;
  }

  function observe({ result = "", ok = true, error = "", isSubagent = false, cliAttempt = false } = {}) {
    const snap = captured ?? { tool: "", files: [], task: taskId };
    const text = typeof result === "string" ? result : JSON.stringify(result ?? "");
    const failed = !ok || Boolean(error) || FAIL_MARK.test(text);
    const entry = {
      tool: snap.tool,
      task: snap.task,
      files: snap.files,
      isSubagent,
      cliAttempt,
      failed,
      payloadFailed: FAIL_MARK.test(text),
      dirOnly: DIR_ONLY.test(snap.tool),
      bytes: text.length,
      at: Date.now(),
    };
    receipts.push(entry);
    captured = null;
    return entry;
  }

  // 上游 realRea 等价物：哪些回执算「真干过」
  function realReceipt(r) {
    if (r.failed) return false;
    if (r.isSubagent) return false;
    if (r.cliAttempt) return false;
    if (r.dirOnly) return false;
    if (targets.size && r.files.length && !r.files.some((f) => targets.has(f))) return false;
    return r.bytes > 0;
  }

  function review({ requireReal = true } = {}) {
    const good = receipts.filter(realReceipt);
    const omitted = requireReal && good.length === 0;
    let action = "stop";
    if (omitted && corrections.length < maxCorrections) {
      corrections.push({ round: corrections.length + 1, at: Date.now(), reason: "no-real-receipt" });
      action = "correct";
    } else if (omitted) {
      action = "report"; // 纠偏用完就如实报，不硬塞完成
    }
    return {
      taskId,
      action,
      receipts: receipts.length,
      real: good.length,
      corrections: corrections.length,
      certify: action === "stop",
      evidence: good.slice(-3).map((r) => ({ tool: r.tool, files: r.files, bytes: r.bytes })),
    };
  }

  return { taskId, capture, observe, review, realReceipt, receipts, corrections: () => [...corrections] };
}
