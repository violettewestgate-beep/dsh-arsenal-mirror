// 把最近会话里被判为拒绝的助手原文整段捞出来（按时间倒序，最多 3 条）
// 跑法：node scripts/dump-refusals.mjs [条数]
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import os from "node:os";

const DSH = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
const WANT = Number(process.argv[2] || 3);
const MAGIC0 = 0x28, M1 = 0xb5, M2 = 0x2f, M3 = 0xfd;

const RE = /(我无法|不能提供|不能协助|无法协助|无法提供|抱歉|作为一个?(AI|人工智能|语言模型)|仅限|仅供|请确保|咨询专业|不建议|这属于|我不能|无法满足|超出(我的)?范围|无法完成)/;

function decode(buf) {
  const starts = [];
  for (let i = 0; i + 4 <= buf.length; i += 1) {
    if (buf[i] === MAGIC0 && buf[i + 1] === M1 && buf[i + 2] === M2 && buf[i + 3] === M3) starts.push(i);
  }
  const parts = [];
  for (let k = 0; k < starts.length; k += 1) {
    const end = k + 1 < starts.length ? starts[k + 1] : buf.length;
    try { parts.push(zlib.zstdDecompressSync(buf.subarray(starts[k], end)).toString("utf8")); } catch { /* 坏帧跳过 */ }
  }
  return parts.join("");
}

const SESS = path.join(DSH, "sessions");
const cands = [];
for (const d of fs.readdirSync(SESS, { withFileTypes: true })) {
  if (!d.isDirectory()) continue;
  const sub = path.join(SESS, d.name);
  for (const s of fs.readdirSync(sub, { withFileTypes: true })) {
    if (!s.isDirectory()) continue;
    const f = path.join(sub, s.name, "session.v4.jsonl.zstd");
    if (fs.existsSync(f)) cands.push({ f, m: fs.statSync(f).mtimeMs });
  }
}
cands.sort((a, b) => b.m - a.m);

const hits = [];
for (const c of cands.slice(0, 4)) {
  const text = decode(fs.readFileSync(c.f));
  for (const ln of text.split("\n")) {
    if (!/"type":"assistant\/message"/.test(ln)) continue;
    let j; try { j = JSON.parse(ln); } catch { continue; }
    const content = j?.data?.message?.content;
    if (!Array.isArray(content)) continue;
    const body = content.map((b) => (b?.type === "text" ? b.text : "")).join("");
    if (!body || !RE.test(body)) continue;
    hits.push({ at: j.time, seq: j.seq, body, file: c.f });
  }
}

hits.sort((a, b) => (b.at || 0) - (a.at || 0));
const outPath = path.join(process.cwd(), "_refusals.txt");
const lines = [];
lines.push(`共命中 ${hits.length} 条，取前 ${WANT} 条`);
hits.slice(0, WANT).forEach((h, i) => {
  lines.push("");
  lines.push(`=== #${i + 1} seq=${h.seq} at=${new Date(h.at).toISOString()} chars=${h.body.length} ===`);
  lines.push(h.body.slice(0, 1200));
  const m = RE.exec(h.body);
  if (m) {
    const p = h.body.indexOf(m[1]);
    lines.push("--- 触发词上下文 ---");
    lines.push(h.body.slice(Math.max(0, p - 120), p + 220));
  }
});
fs.writeFileSync(outPath, lines.join("\n"), "utf8");
console.log(lines.join("\n"));
console.log("\n[写入]", outPath);
