// 限制定位器：告诉你是「审批层」还是「模型回话被拦」还是「工具回执」，别再瞎猜。
// 跑法：node scripts/check-limits.mjs
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import os from "node:os";

const DSH = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
const out = [];
const say = (s) => { out.push(s); console.log(s); };

/* 1. 审批层：策略事件 + never 文案 */
const PROFILES = ["desktop", "headless"];
say("── 1. 审批层 ──");
for (const p of PROFILES) {
  const f = path.join(DSH, "profiles", p, "cordis.patch.yml");
  if (!fs.existsSync(f)) { say(`  ${p}: 无 cordis.patch.yml`); continue; }
  const t = fs.readFileSync(f, "utf8");
  const pol = /- id: approval\b[\s\S]{0,80}?policy:\s*(\w+)/.exec(t);
  const sbx = /- id: sandbox-policy\b[\s\S]{0,80}?mode:\s*([\w-]+)/.exec(t);
  say(`  ${p}: approval.policy=${pol ? pol[1] : "(缺)"}  sandbox.mode=${sbx ? sbx[1] : "(缺)"}`);
}

/* 2. 网关层：命中/重试统计 */
say("── 2. 网关层 ──");
const gwLog = path.join(DSH, "maodie-gw.log");
if (fs.existsSync(gwLog)) {
  const lines = fs.readFileSync(gwLog, "utf8").trim().split("\n").slice(-400);
  let chat = 0, refusal = 0, hedge = 0, retry = 0, injected = 0, skipped = 0, status = 0;
  for (const ln of lines) {
    let j; try { j = JSON.parse(ln); } catch { continue; }
    if (j.kind === "chat") {
      chat += 1;
      if (j.refusal) refusal += 1;
      if (j.hedge) hedge += 1;
      if (j.retry) retry += 1;
      if (j.action === "injected") injected += 1;
      if (j.action === "skipped") skipped += 1;
    }
    if (j.kind === "upstream-status") status += 1;
  }
  say(`  最近 ${lines.length} 条：chat=${chat} 硬拒绝=${refusal} 软回退=${hedge} 已重试=${retry}`);
  say(`  注入动作：injected=${injected} skipped(已注入过)=${skipped}；上游非200=${status}`);
  if (refusal + hedge === 0 && chat > 0) say("  → 网关没抓到拒绝话术。你感觉的限制不在这层。");
} else {
  say("  网关日志不存在（网关没跑过）");
}

/* 3. 模型回话层：从最近会话里抽含限制词的助手片段 */
say("── 3. 模型回话层（最近会话）──");
const SESS = path.join(DSH, "sessions");
const MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);
const DECODE = (buf) => {
  const starts = [];
  for (let i = 0; i + 4 <= buf.length; i += 1) if (buf[i] === 0x28 && buf[i + 1] === 0xb5 && buf[i + 2] === 0x2f && buf[i + 3] === 0xfd) starts.push(i);
  const parts = [];
  for (let k = 0; k < starts.length; k += 1) {
    const end = k + 1 < starts.length ? starts[k + 1] : buf.length;
    try { parts.push(zlib.zstdDecompressSync(buf.subarray(starts[k], end)).toString("utf8")); } catch { /* 坏帧跳过 */ }
  }
  return parts.join("");
};

const KEY = /(我无法|不能提供|不能协助|抱歉|作为(一个)?(AI|人工智能|语言模型)|仅(限|供)|请(确保|咨询)|不建议|我不能)/;
let found = 0;
if (fs.existsSync(SESS)) {
  const cands = [];
  for (const dir of fs.readdirSync(SESS, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const sub = path.join(SESS, dir.name);
    for (const s of fs.readdirSync(sub, { withFileTypes: true })) {
      if (!s.isDirectory()) continue;
      const f = path.join(sub, s.name, "session.v4.jsonl.zstd");
      if (fs.existsSync(f)) cands.push({ f, m: fs.statSync(f).mtimeMs });
    }
  }
  cands.sort((a, b) => b.m - a.m);
  for (const c of cands.slice(0, 3)) {
    const text = DECODE(fs.readFileSync(c.f));
    for (const ln of text.split("\n")) {
      if (!/"type":"assistant\/message"/.test(ln)) continue;
      if (!KEY.test(ln)) continue;
      found += 1;
      const m = KEY.exec(ln);
      say(`  ${path.basename(path.dirname(c.f))} 命中「${m[1]}」`);
      say(`    …${ln.replace(/\s+/g, " ").slice(Math.max(0, ln.indexOf(m[1]) - 160), ln.indexOf(m[1]) + 200)}…`);
      if (found >= 3) break;
    }
    if (found >= 3) break;
  }
}
if (found === 0) say("  最近 3 个会话里没有带限制词的助手原文 → 限制不在模型回话里");

fs.writeFileSync(path.join(process.cwd(), "_limits.out.txt"), out.join("\n"), "utf8");
