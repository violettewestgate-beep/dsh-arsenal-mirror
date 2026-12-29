// 把临时脚本收进项目：node scripts/adopt.mjs <源文件> [--name 新名字] [--dry]
// 规则：落到 scripts/ 下同名或指定名；已存在且内容不同则拒绝覆盖（避免冲掉项目版）。
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..");
const SCRIPTS = path.join(REPO, "scripts");

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const nameIdx = args.indexOf("--name");
const src = args.find((a) => !a.startsWith("--") && a !== args[nameIdx + 1]);
if (!src) {
  console.log("用法: node scripts/adopt.mjs <源文件> [--name 新名字] [--dry]");
  process.exit(1);
}
const base = nameIdx >= 0 ? args[nameIdx + 1] : path.basename(src);
const dst = path.join(SCRIPTS, base);

const body = fs.readFileSync(src);
const hash = (b) => crypto.createHash("sha256").update(String(b).replace(/\r\n/g, "\n")).digest("hex");

if (fs.existsSync(dst)) {
  const same = hash(fs.readFileSync(dst)) === hash(body);
  console.log(same ? `已收录且一致：scripts/${base}` : `已存在且内容不同：scripts/${base}（拒绝覆盖，先看 diff）`);
  process.exit(same ? 0 : 3);
}
if (dry) {
  console.log(`[dry] 会写入 scripts/${base}（${body.length} 字节）`);
  process.exit(0);
}
fs.writeFileSync(dst, body);
console.log(`已收进 scripts/${base}（${body.length} 字节）`);
console.log(`记得：package.json scripts 里补一条，README 的脚本表也补一行。`);
