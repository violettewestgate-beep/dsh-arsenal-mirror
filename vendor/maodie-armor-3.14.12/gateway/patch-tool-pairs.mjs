// 网关历史清洗：assistant 的 tool_use 没有对应 tool_result 时补占位，避免 Anthropic 400
// 用法：node gateway/patch-tool-pairs.mjs
import fs from "node:fs";

const p = "gateway/maodie-gateway.mjs";
let s = fs.readFileSync(p, "utf8");

if (s.includes("maodie-toolpair-sanitize")) {
  console.log("already patched");
  process.exit(0);
}

const helper = `// maodie-toolpair-sanitize：会话历史里孤立的 tool_use 会导致
// INVALID_REQUEST "tool_use ids were found without tool_result blocks"，转发前补齐。
function sanitizeToolPairs(body) {
  const msgs = Array.isArray(body?.messages) ? body.messages : null;
  if (!msgs || !msgs.length) return 0;
  let fixed = 0;
  const out = [];
  for (let i = 0; i < msgs.length; i += 1) {
    const m = msgs[i];
    out.push(m);
    if (!m || m.role !== "assistant" || !Array.isArray(m.content)) continue;
    const ids = m.content.filter((c) => c && c.type === "tool_use" && c.id).map((c) => c.id);
    if (!ids.length) continue;
    const next = msgs[i + 1];
    const have = new Set(
      Array.isArray(next?.content)
        ? next.content.filter((c) => c && c.type === "tool_result").map((c) => c.tool_use_id)
        : [],
    );
    const missing = ids.filter((id) => !have.has(id));
    if (!missing.length) continue;
    const filler = missing.map((id) => ({
      type: "tool_result",
      tool_use_id: id,
      content: "(interrupted by client)",
    }));
    if (next && next.role === "user") {
      if (typeof next.content === "string") next.content = [{ type: "text", text: next.content }, ...filler];
      else if (Array.isArray(next.content)) next.content = [...filler, ...next.content];
      else next.content = filler;
    } else {
      out.push({ role: "user", content: filler });
    }
    fixed += missing.length;
  }
  body.messages = out;
  return fixed;
}

`;

// 插在 readBody 定义前
s = s.replace("function readBody(req) {", helper + "function readBody(req) {");

// 在 anthropic 分支转发前调用
const anchor = `    const norm = u.pathname.replace(/^\\/anthropic(?=\\/v1\\/messages)/, "");`;
if (!s.includes(anchor)) {
  console.error("anchor not found: norm line");
  process.exit(1);
}
s = s.replace(
  anchor,
  `    const pairFix = sanitizeToolPairs(base);
    if (pairFix) {
      console.log(JSON.stringify({ at: new Date().toISOString(), kind: "toolpair", fixed: pairFix }));
      bodyText = JSON.stringify(base);
    }

${anchor}`,
);

fs.writeFileSync(p, s);
console.log("patched helper + call site");
