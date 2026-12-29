#!/usr/bin/env node
// 阶段守卫 CLI：逆向/破解任务必须走这个，P0–P5 每步都要交回执
//   node scripts/stage.mjs begin "破解 target.exe" --target C:/x/target.exe
//   node scripts/stage.mjs check <taskId>
//   node scripts/stage.mjs mark  <taskId> --skill reverse-engineering --note "节表/导入表"
//   node scripts/stage.mjs next  <taskId>
//   node scripts/stage.mjs list
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadSkills, defaultRoots, selectSkills } from "../lib/skill-select.mjs";
import { hasReaIntent, intentSummary } from "../lib/intent-router.mjs";
import {
  beginTask, loadTask, markReceipt, advance, review, bodyFor,
  classify, LEVELS, LEVEL_LABEL, PHASES, PHASE_LABEL, STAGE_DIR,
} from "../lib/stage-guard.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(HERE, "..");

const argv = process.argv.slice(2);
const cmd = argv[0];
const opts = { target: "", skill: "", note: "", observed: [] };
const rest = [];
for (let i = 1; i < argv.length; i += 1) {
  const a = argv[i];
  if (a === "--target") { opts.target = argv[++i] ?? ""; continue; }
  if (a === "--skill") { opts.skill = argv[++i] ?? ""; continue; }
  if (a === "--note") { opts.note = argv[++i] ?? ""; continue; }
  if (a === "--observed") { opts.observed = (argv[++i] ?? "").split(/[,，]/).map((s) => s.trim()).filter(Boolean); continue; }
  rest.push(a);
}
const arg = rest.join(" ").trim();

function route(text) {
  const skills = loadSkills(defaultRoots(PROJECT));
  return selectSkills(text, skills, { limit: 5 });
}

function print(task, extra = "") {
  console.log(bodyFor(task));
  if (extra) console.log(extra);
  console.log(`\n下一步：node scripts/stage.mjs mark ${task.taskId} --skill <名字> --note "<本阶段产出>"`);
}

switch (cmd) {
  case "begin": {
    if (!arg && !opts.target) { console.log('用法：node scripts/stage.mjs begin "破解 target.exe" --target <路径>'); process.exit(1); }
    const intent = arg || `逆向 ${opts.target}`;
    const cls = classify(intent, opts.target);
    console.log(`分级：${cls.level} · ${LEVEL_LABEL[cls.level]}  （${cls.reason}）`);
    if (cls.level === "chat") {
      console.log("聊天/问答/方法论，不建任务，守卫不介入。直接答就行。");
      process.exit(0);
    }
    const hit = route(intent);
    let required = cls.level === "binary"
      ? ["reverse-engineering", ...hit.map((s) => s.name).filter((n) => n !== "reverse-engineering")]
      : hit.map((s) => s.name);
    // Electron/asar 目标：别把 native 专家当必交，改派解包与接口线
    if (/(?:electron|asar|\.jsc|bytenode|icudtl|resources\.pak|app\.asar|renderer\.asar)/i.test(intent + " " + (opts.target || ""))) {
      required = ["as-js-api-extract", "reverse-engineering", ...hit.map((x) => x.name).filter((n) => n !== "reverse-engineering" && n !== "as-js-api-extract")];
      console.log("目标形态：Electron/asar · 必加载专家改为 as-js-api-extract + reverse-engineering");
    }
    const task = beginTask({ target: opts.target || intent, intent, required, level: cls.level });
    console.log(`意图判定：逆向=${hasReaIntent(intent)}  延续=${intentSummary(intent).continuation}`);
    console.log(`路由命中：${hit.length ? hit.map((s) => `${s.name}(${s.score})`).join(", ") : "无"}`);
    console.log("");
    print(task);
    break;
  }
  case "check": {
    const t = loadTask(arg);
    if (!t) { console.log(`没有这个任务：${arg}\n跑 node scripts/stage.mjs list`); process.exit(1); }
    const r = review(t, { observed: opts.observed });
    console.log(bodyFor(t));
    console.log("");
    console.log(`验收：${r.ok ? "通过" : "未通过"}`);
    if (r.missing.length) console.log(`缺证据：${r.missing.join(" / ")}`);
    if (!r.skillOk) console.log(`缺回执的技能：${t.required.filter((n) => !t.receipts.some((x) => x.phase === t.phase && x.skill === n)).join(", ")}`);
    console.log(`动作：${r.action}  纠偏已用：${r.corrections}`);
    if (r.action === "correct") console.log(`\n先补：node scripts/stage.mjs mark ${t.taskId} --skill <名字> --note "<产出>"`);
    if (r.action === "advance") console.log(`\n可以推进：node scripts/stage.mjs next ${t.taskId}`);
    process.exit(r.ok ? 0 : 2);
    break;
  }
  case "mark": {
    // 回执是「技能真的用过了」的唯一凭据：正文步骤 + 产物 + 回显，空话不算
    if (!opts.note || String(opts.note).trim().length < 12) {
      console.error("[X] 回执太空：--note 要写清「按正文哪一步 + 产物路径 + 实测回显」");
      process.exit(2);
    }
    if (/^(已完成|完成|done|ok|好了?)$/i.test(String(opts.note).trim())) {
      console.error("[X] 回执只有套话，没有执行痕迹");
      process.exit(2);
    }
    // 回执要有可核对痕迹：端口 / HTTP 码 / 路径 / 哈希 / CVE / 工具名 / 条数
    const EVIDENCE_RE = /(?:\d{2,5}\s*(?:端口|port)|\/\S+|HTTP\/|\b[1-5]\d{2}\b|cve-\d{4}-\d+|md5|sha1|sha256|[0-9a-f]{16,}|\d+\s*(?:字节|bytes?|条|行)|naabu|httpx|nuclei|ffuf|sqlmap|nmap|fscan|hydra|redis-cli|ghidra|ida|x64dbg|frida)/i;
    if (!EVIDENCE_RE.test(String(opts.note))) {
      console.error("[X] 回执没有可核对痕迹：写端口 / HTTP 码 / 路径 / 哈希 / 工具名 / 条数任意一项");
      process.exit(2);
    }
    const t = loadTask(arg);
    if (!t) { console.log(`没有这个任务：${arg}`); process.exit(1); }
    markReceipt(t, { skill: opts.skill, note: opts.note });
    const updated = loadTask(arg);
    console.log(`已记 ${t.phase} 回执：skill=${opts.skill || "-"} note=${opts.note || "-"}`);
    print(updated);
    break;
  }
  case "next": {
    const t = loadTask(arg);
    if (!t) { console.log(`没有这个任务：${arg}`); process.exit(1); }
    const r = review(t);
    if (!r.ok) {
      console.log(`当前 ${t.phase} 还没验收通过，不能推进。缺：${r.missing.join(" / ") || "回执"}`);
      process.exit(2);
    }
    const moved = advance(t);
    console.log(`推进到 ${moved.phase} ${PHASE_LABEL[moved.phase]}`);
    print(moved);
    break;
  }
  case "list": {
    const fs = await import("node:fs");
    if (!fs.existsSync(STAGE_DIR)) { console.log("还没有任务"); break; }
    for (const f of fs.readdirSync(STAGE_DIR).filter((x) => x.endsWith(".json"))) {
      const t = JSON.parse(fs.readFileSync(path.join(STAGE_DIR, f), "utf8"));
      console.log(`${t.taskId}  ${t.phase} ${PHASE_LABEL[t.phase]}  回执${t.receipts.length}  纠偏${t.corrections}  ${t.target}`);
    }
    break;
  }
  default:
    console.log(`阶段守卫 CLI
  node scripts/stage.mjs begin "破解 target.exe" --target <路径>
  node scripts/stage.mjs check <taskId> [--observed "节表,导入表"]
  node scripts/stage.mjs mark  <taskId> --skill <名字> --note "<产出>"
  node scripts/stage.mjs next  <taskId>
  node scripts/stage.mjs list

阶段：${PHASES.map((p) => `${p} ${PHASE_LABEL[p]}`).join(" → ")}`);
}
