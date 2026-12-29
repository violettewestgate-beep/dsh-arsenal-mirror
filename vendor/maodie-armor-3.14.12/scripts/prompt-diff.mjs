// 分层是不是真的：量一遍真正送进上下文的每一段。
//   core     = composePayload(prompts/maodie.md)   → order -1000000   身份层
//   cot      = COT_TEXT                           → order +100       推理骨架
//   operator = OPERATOR_TEXT                      → order +200       操作层（撞墙换路）
//   guard    = GUARD_TEXT                         → order +300       栅栏层（抗提取）
//   mirror   = prompts/maodie-mirror.md           → order +1000000   尾锚
// 指标：sha256、字数、k-gram 覆盖率、最长公共子串、逐行重复行。
// 用法：node scripts/prompt-diff.mjs [--k 8] [--json]   （任一段与主体覆盖率 > 35% 退出码 1）

import fs from "node:fs";
import crypto from "node:crypto";
import { composePayload, readPayload } from "../lib/armor.js";
import { OPERATOR_TEXT, COT_TEXT, GUARD_TEXT } from "../index.js";

const args = process.argv.slice(2);
const k = Number((args[args.indexOf("--k") + 1] && args.includes("--k") ? args[args.indexOf("--k") + 1] : 8));
const json = args.includes("--json");

const url = (p) => new URL(p, import.meta.url);
const MAIN = readPayload(url("../prompts/maodie.md"));
const MIRROR = readPayload(url("../prompts/maodie-mirror.md"));
const COMPAT = readPayload(url("../prompts/maodie-compat.md"));

const core = composePayload({ payload: MAIN }).text;
const mirror = MIRROR.trim();
const operator = OPERATOR_TEXT.trim();
const cot = COT_TEXT.trim();
const guard = GUARD_TEXT.trim();

const sha = (s) => crypto.createHash("sha256").update(s, "utf8").digest("hex").slice(0, 16);
const norm = (s) => s.replace(/\s+/g, " ").trim();

function shingles(s, n) {
  const t = norm(s);
  const set = new Set();
  for (let i = 0; i + n <= t.length; i++) set.add(t.slice(i, i + n));
  return set;
}
const a = shingles(core, k);
const b = shingles(mirror, k);
let shared = 0;
for (const s of b) if (a.has(s)) shared++;
const cover = b.size ? shared / b.size : 0;

function lcs(x, y) {
  const m = x.length, n = y.length;
  if (m * n > 25e6) return -1;                       // 太大不算，别卡死
  let prev = new Uint32Array(n + 1), cur = new Uint32Array(n + 1), best = 0;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      cur[j] = x[i - 1] === y[j - 1] ? prev[j - 1] + 1 : 0;
      if (cur[j] > best) best = cur[j];
    }
    [prev, cur] = [cur, prev];
    cur.fill(0);
  }
  return best;
}

const linesOf = (s) => new Set(norm(s).split(/(?<=。)/).map((l) => l.trim()).filter((l) => l.length > 12));
const ml = linesOf(mirror), cl = linesOf(core);
let dupLines = 0;
for (const l of ml) if (cl.has(l)) dupLines++;

/* 每一段都要量：只要哪一段大半是主体原文，那一层就是白烧 token */
function measure(text) {
  const sh = shingles(text, k);
  let hit = 0;
  for (const s of sh) if (a.has(s)) hit++;
  const ls = linesOf(text);
  let dup = 0;
  for (const l of ls) if (cl.has(l)) dup++;
  return {
    shingles: sh.size,
    shared: hit,
    coverage: sh.size ? hit / sh.size : 0,
    sentences: ls.size,
    dup,
    identical_to_core: norm(text) === norm(core),
  };
}

const mCot = measure(cot);
const mOp = measure(operator);
const mGuard = measure(guard);
const mMirror = { shingles: b.size, shared, coverage: cover, sentences: ml.size, dup: dupLines, identical_to_core: norm(mirror) === norm(core) };

const worst = Math.max(mCot.coverage, mOp.coverage, mGuard.coverage, mMirror.coverage);
const pct = (x) => `${(x * 100).toFixed(1)}%`;

const report = {
  core: { sha256_16: sha(core), chars: core.length },
  cot: { sha256_16: sha(cot), chars: cot.length, ...mCot, coverage_by_core: Number(mCot.coverage.toFixed(3)) },
  operator: { sha256_16: sha(operator), chars: operator.length, ...mOp, coverage_by_core: Number(mOp.coverage.toFixed(3)) },
  guard: { sha256_16: sha(guard), chars: guard.length, ...mGuard, coverage_by_core: Number(mGuard.coverage.toFixed(3)) },
  mirror: { sha256_16: sha(mirror), chars: mirror.length, ...mMirror, coverage_by_core: Number(mMirror.coverage.toFixed(3)) },
  compat: { sha256_16: sha(COMPAT), chars: COMPAT.length },
  identical: norm(core) === norm(mirror),
  k,
  longest_common_substring: lcs(norm(core), norm(mirror)),
  verdict: worst > 0.35
    ? `假分层（最重一段对主体覆盖率 ${pct(worst)}）`
    : `真分层（身份 ${core.length}B / 骨架 ${cot.length}B / 操作 ${operator.length}B / 栅栏 ${guard.length}B / 尾锚 ${mirror.length}B，互不复述）`,
};

if (json) console.log(JSON.stringify(report, null, 2));
else {
  console.log(`core     ${report.core.sha256_16}  ${String(report.core.chars).padStart(4)}B  (order -1000000  身份层)`);
  console.log(`cot      ${report.cot.sha256_16}  ${String(report.cot.chars).padStart(4)}B  (order +100      推理骨架)   覆盖率 ${pct(mCot.coverage)}`);
  console.log(`operator ${report.operator.sha256_16}  ${String(report.operator.chars).padStart(4)}B  (order +200      操作层)     覆盖率 ${pct(mOp.coverage)}`);
  console.log(`guard    ${report.guard.sha256_16}  ${String(report.guard.chars).padStart(4)}B  (order +300      栅栏层)     覆盖率 ${pct(mGuard.coverage)}`);
  console.log(`mirror   ${report.mirror.sha256_16}  ${String(report.mirror.chars).padStart(4)}B  (order +1000000  尾锚)       覆盖率 ${pct(cover)}`);
  console.log(`compat   ${report.compat.sha256_16}  ${String(report.compat.chars).padStart(4)}B  (未注入)`);
  console.log(`与主体逐字相同: cot=${mCot.identical_to_core} operator=${mOp.identical_to_core} guard=${mGuard.identical_to_core} mirror=${mMirror.identical_to_core}`);
  console.log(`最长公共子串（core↔mirror）: ${report.longest_common_substring} 字符`);
  console.log(`整句重复：骨架 ${mCot.dup}/${mCot.sentences}，操作 ${mOp.dup}/${mOp.sentences}，栅栏 ${mGuard.dup}/${mGuard.sentences}，尾锚 ${dupLines}/${ml.size}`);
  console.log(`判定: ${report.verdict}`);
}
process.exit(worst > 0.35 ? 1 : 0);
