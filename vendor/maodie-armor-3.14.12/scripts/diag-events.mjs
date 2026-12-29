#!/usr/bin/env node
// 查 maodie 事件库：看 skill_route 注入到底发生过没有
// 用法：node scripts/diag-events.mjs [--kind skill_route] [--limit 10]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const args = process.argv.slice(2);
const kindIdx = args.indexOf("--kind");
const kind = kindIdx >= 0 ? args[kindIdx + 1] : null;
const limIdx = args.indexOf("--limit");
const limit = limIdx >= 0 ? Number(args[limIdx + 1]) || 10 : 10;

const cands = [
  path.join(os.homedir(), ".dsh", "maodie-console", "console.db"),
  path.join(os.homedir(), ".dsh", "maodie.db"),
  path.join(os.homedir(), ".dsh", "maodie.sqlite"),
  path.join(os.homedir(), ".dsh", "data", "maodie.db"),
];
const db_file = cands.find((f) => fs.existsSync(f));
if (!db_file) {
  console.log("找不到事件库，候选路径：");
  for (const c of cands) console.log("  " + c);
  process.exit(0);
}
console.log("库文件: " + db_file + "  " + (fs.statSync(db_file).size / 1024).toFixed(0) + " KB\n");

const db = new DatabaseSync(db_file, { readOnly: true });

try {
  const tables = db.prepare("select name from sqlite_master where type='table'").all();
  console.log("表: " + tables.map((t) => t.name).join(", ") + "\n");
} catch (e) {
  console.log("读表失败: " + e.message);
}

try {
  const rows = db.prepare("select kind, count(*) as c from event group by kind order by c desc limit 20").all();
  console.log("事件类型分布:");
  for (const r of rows) console.log("  " + String(r.kind).padEnd(16) + " x" + r.c);
} catch (e) {
  console.log("类型分布查询失败: " + e.message);
}

console.log("");
const q = kind
  ? db.prepare("select created_at, kind, text from event where kind = ? order by created_at desc limit ?")
  : db.prepare("select created_at, kind, text from event order by created_at desc limit ?");
const rows = kind ? q.all(kind, limit) : q.all(limit);
console.log(`最近 ${rows.length} 条${kind ? " kind=" + kind : ""}:`);
for (const r of rows) console.log(`  [${r.created_at}] ${String(r.kind).padEnd(14)} ${String(r.text || "").slice(0, 100)}`);

db.close();
