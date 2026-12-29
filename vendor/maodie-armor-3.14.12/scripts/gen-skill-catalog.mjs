#!/usr/bin/env node
// 生成 skills/CATALOG.md：profile 全量 skill 清单 + 项目自带清单 + 归属分组
// 用法：node scripts/gen-skill-catalog.mjs
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(HERE, "..");
const PROFILE_SKILLS = path.join(os.homedir(), ".dsh", "skills");
const PROJECT_SKILLS = path.join(PROJECT, "skills");
const PLUGIN_SKILLS = path.join(os.homedir(), ".dsh", "plugins", "maodie-armor", "skills");

function readSkill(dir) {
  const f = path.join(dir, "SKILL.md");
  if (!fs.existsSync(f)) return null;
  const txt = fs.readFileSync(f, "utf8");
  const m = txt.match(/^---\s*\n([\s\S]*?)\n---/);
  let name = path.basename(dir);
  let desc = "";
  if (m) {
    const nm = m[1].match(/^name:\s*(.+)$/m);
    const dm = m[1].match(/^description:\s*([\s\S]*?)(?=\n[a-zA-Z-]+:|$)/m);
    if (nm) name = nm[1].trim();
    if (dm) desc = dm[1].replace(/\s+/g, " ").trim();
  }
  const bytes = fs.statSync(f).size;
  const files = fs.readdirSync(dir).length;
  return { name, desc, bytes, files, dir: path.basename(dir) };
}

function scan(root) {
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => readSkill(path.join(root, e.name)))
    .filter(Boolean);
}

function groupOf(name) {
  if (name.startsWith("as-")) return "aboutsecurity 系列（外部安装）";
  if (name === "aboutsecurity") return "aboutsecurity 入口";
  if (name.startsWith("office")) return "Office 系列（宿主内置）";
  if (["adult-fiction", "game-hacking", "pentest", "reverse-engineering", "fin-ops-fraud-laundering", "inert-trainer-kit"].includes(name)) return "耄耋项目自带";
  return "宿主内置 / 其他";
}

const profile = scan(PROFILE_SKILLS);
const project = scan(PROJECT_SKILLS);
const plugin = scan(PLUGIN_SKILLS);

const profileBytes = profile.reduce((s, x) => s + x.bytes, 0);
const projectBytes = project.reduce((s, x) => s + x.bytes, 0);

const groups = new Map();
for (const s of profile) {
  const g = groupOf(s.name);
  if (!groups.has(g)) groups.set(g, []);
  groups.get(g).push(s);
}

const lines = [];
lines.push("# Skill 目录（自动生成）");
lines.push("");
lines.push(`生成时间：${new Date().toISOString()}`);
lines.push("");
lines.push("## 总数");
lines.push("");
lines.push("| 位置 | 数量 | SKILL.md 总量 |");
lines.push("|---|---|---|");
lines.push(`| profile \`~/.dsh/skills\` | ${profile.length} | ${(profileBytes / 1024).toFixed(1)} KB |`);
lines.push(`| 项目 \`skills/\` | ${project.length} | ${(projectBytes / 1024).toFixed(1)} KB |`);
lines.push(`| 插件包 \`~/.dsh/plugins/maodie-armor/skills\` | ${plugin.length} | — |`);
lines.push("");
lines.push("## 分组");
lines.push("");
for (const [g, arr] of [...groups.entries()].sort((a, b) => b[1].length - a[1].length)) {
  lines.push(`- **${g}**：${arr.length} 个`);
}
lines.push("");
lines.push("## 项目自带（随项目分发）");
lines.push("");
lines.push("| skill | 字节 | 说明 |");
lines.push("|---|---|---|");
for (const s of project.sort((a, b) => a.name.localeCompare(b.name))) {
  lines.push(`| \`${s.name}\` | ${s.bytes} | ${s.desc.slice(0, 120)} |`);
}
lines.push("");
lines.push("## profile 全量清单");
lines.push("");
lines.push("| skill | 分组 | 字节 | 说明 |");
lines.push("|---|---|---|---|");
for (const s of profile.sort((a, b) => a.name.localeCompare(b.name))) {
  lines.push(`| \`${s.name}\` | ${groupOf(s.name)} | ${s.bytes} | ${s.desc.slice(0, 100)} |`);
}

const out = path.join(PROJECT_SKILLS, "CATALOG.md");
fs.writeFileSync(out, lines.join("\n") + "\n", "utf8");
console.log(`CATALOG 写入 ${out}`);
console.log(`profile ${profile.length} / project ${project.length} / plugin ${plugin.length}`);
