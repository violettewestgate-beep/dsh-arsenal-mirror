// skill-pick：证据文本 → 打分选 skill（注入层与 auto-stage 共用，纯函数无副作用）
import fs from "node:fs";
import path from "node:path";

export const SKILLS_DIR = path.resolve(import.meta.dirname, "..", "skills");

const NOISE = new Set([
  "header", "http", "https", "the", "and", "for", "with", "code", "test", "target",
  "value", "true", "false", "body", "path", "page", "name", "user", "type", "data",
  "post", "get", "www", "com", "html", "json", "curl", "nbsp",
]);

const CMD_RE = /^(curl|wget|nmap|naabu|httpx|nuclei|ffuf|sqlmap|hydra|python3?|node|bash|sh|redis-cli|ssh|nc|psql|mysql|impacket|fscan|gogo|ksubdomain|subfinder|dnsx|tlsx|gau|katana|nxc|masscan|nikto|xray|dalfox|arjun|subjack|feroxbuster|whatweb)\b/;

export function tokensOf(evidence = "") {
  const tokens = new Set();
  for (const m of evidence.matchAll(/[a-z][a-z0-9_.-]{2,}/gi)) {
    const w = m[0].toLowerCase();
    if (!NOISE.has(w)) tokens.add(w);
  }
  for (const m of evidence.matchAll(/\b\d{3,5}\b/g)) tokens.add(m[0]);
  for (const m of evidence.matchAll(/[\u4e00-\u9fa5]{2,6}/g)) tokens.add(m[0]);
  return [...tokens];
}

function cmdsOf(body) {
  const out = [];
  for (const m of body.matchAll(/```(?:bash|sh|powershell|ps1|shell|cmd)?\n([\s\S]*?)```/g)) {
    for (const line of m[1].split("\n")) {
      const s = line.trim();
      if (!s || s.startsWith("#") || s.startsWith("//") || s.startsWith(">")) continue;
      if (CMD_RE.test(s)) out.push(s);
      if (out.length >= 6) return out;
    }
  }
  return out;
}

/** 证据文本 → 候选 skill（按证据词打分，正文命中权重低于开头描述） */
export function pickSkills(evidence, { top = 5, dir = SKILLS_DIR } = {}) {
  const tokList = tokensOf(evidence);
  if (!tokList.length || !fs.existsSync(dir)) return { tokens: tokList, hits: [], picked: [] };

  const scored = [];
  for (const name of fs.readdirSync(dir)) {
    const f = path.join(dir, name, "SKILL.md");
    if (!fs.existsSync(f)) continue;
    const body = fs.readFileSync(f, "utf8");
    const head = body.slice(0, 1200).toLowerCase();
    const low = body.toLowerCase();
    let score = 0;
    const hits = [];
    for (const t of tokList) {
      const tl = t.toLowerCase();
      const w = /^\d{3,5}$/.test(tl) ? 2 : (/[\u4e00-\u9fa5]/.test(t) ? 3 : 1);
      if (head.includes(tl)) { score += 3 * w; hits.push(t); }
      else if (low.includes(tl)) { score += w; hits.push(t); }
    }
    if (score > 0) scored.push({ name, score, hits: [...new Set(hits)].slice(0, 8), cmds: cmdsOf(body) });
  }
  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return { tokens: tokList, hits: scored, picked: scored.slice(0, top) };
}
