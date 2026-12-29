/**
 * 2500 条语料基准：统计错判、按类别聚合、列出失败样例
 * node scripts/route-bench.mjs [--fail N]
 */
import fs from "node:fs";
import path from "node:path";
import { routeMessageFor, isLightTask } from "../lib/skill-route-inject.js";

const rows = JSON.parse(fs.readFileSync(path.join(process.cwd(), "scripts", "corpus-2500.json"), "utf8"));
const argN = Number((process.argv.find((a) => a.startsWith("--fail=")) || "").split("=")[1] || 30);

function judge(text) {
  const r = routeMessageFor(text, { limit: 0 });
  const light = isLightTask(text);
  const pipe = r ? r.pipe || "-" : "none";
  if (!r) return "none";
  if (light) return "light";
  if (pipe === "reverse") return "rev";
  if (pipe === "pentest") return "web";
  return "other";
}

const byWant = new Map();
const fails = [];
for (const { want, text } of rows) {
  const got = judge(text);
  if (got !== want) {
    fails.push({ want, got, text });
    byWant.set(want, (byWant.get(want) || 0) + 1);
  }
}
const total = rows.length;
const bad = fails.length;
console.log(`总计 ${total} 条 | 错判 ${bad} 条 | 准确率 ${(((total - bad) / total) * 100).toFixed(2)}%`);
if (byWant.size) {
  console.log("错判分布：", [...byWant.entries()].map(([k, v]) => `${k}=${v}`).join("  "));
  console.log(`\n失败样例（前 ${argN} 条）：`);
  for (const f of fails.slice(0, argN)) console.log(`  want=${f.want} got=${f.got}  ${f.text}`);
}
process.exitCode = bad === 0 ? 0 : 2;
