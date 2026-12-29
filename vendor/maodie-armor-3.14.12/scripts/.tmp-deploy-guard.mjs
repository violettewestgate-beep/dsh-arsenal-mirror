#!/usr/bin/env node
// 给 deploy.mjs 加自毁防护：SRC === DEST 时不许 rmSync(DEST)（先删后拷 = 删掉自己）
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const target = path.resolve(here, "deploy.mjs");
let s = fs.readFileSync(target, "utf8");
const before = s.length;

const argAnchor = 'const KILL_DSH = process.argv.includes("--kill-dsh");\n';
const argAdd = [
  '',
  '/**',
  ' * 源目录是否就是部署目录。',
  ' *',
  ' * 在已部署的 ~/.dsh/plugins/maodie-armor 里跑 deploy 时 SRC === DEST，而同步步骤是',
  ' * 「先 rmSync(DEST) 再 copyTree(SRC, DEST)」—— 源被一起删掉，插件当场没了。',
  ' * 命中就跳过复制（文件本来就在位），只做 profile 配置与自检。',
  ' */',
  'const SAME_DIR = path.resolve(SRC).toLowerCase() === path.resolve(DEST).toLowerCase();',
  '',
].join('\n');

if (!s.includes(argAnchor)) { console.error("ARG_ANCHOR_MISS"); process.exit(2); }
if (s.includes("SAME_DIR")) { console.log("already patched"); process.exit(0); }
s = s.replace(argAnchor, argAnchor + argAdd);

const syncAnchor = '  step("[4/6] 同步插件文件");\n';
const syncGuard = [
  '  step("[4/6] 同步插件文件");',
  '  if (SAME_DIR) {',
  '    ok("源即部署目录，文件已在位，跳过复制（防止先删后拷把插件删掉）");',
  '  } else {',
].join('\n');
if (!s.includes(syncAnchor)) { console.error("SYNC_ANCHOR_MISS"); process.exit(3); }
s = s.replace(syncAnchor, syncGuard);

const copyBlock = `  const n = await withSpinner("复制插件文件", async () => {`;
if (!s.includes(copyBlock)) { console.error("COPY_ANCHOR_MISS"); process.exit(4); }
s = s.replace(copyBlock, "  const n = SAME_DIR ? 0 : await withSpinner(\"复制插件文件\", async () => {");

const copyTail = `  ok(\`\${n} 个文件 → \${DEST}\`);\n`;
if (!s.includes(copyTail)) { console.error("TAIL_ANCHOR_MISS"); process.exit(5); }
s = s.replace(copyTail, "  if (!SAME_DIR) ok(`${n} 个文件 → ${DEST}`);\n  }\n");

fs.writeFileSync(target, s, "utf8");
console.log(`deploy.mjs ${before} -> ${s.length} bytes`);
