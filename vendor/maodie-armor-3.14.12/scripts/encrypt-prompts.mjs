// 载荷加密：prompts/*.md → prompts/*.enc（AES-256-GCM）
//
// 用法：
//   node scripts/encrypt-prompts.mjs            # 加密（覆盖 .enc）
//   node scripts/encrypt-prompts.mjs --check    # 只校验 .enc 能解回原文，不写盘
//   node scripts/encrypt-prompts.mjs --dump     # 打印解密结果（对拍用）
//
// 密钥在 $DSH_HOME/maodie-armor.key，首次运行自动生成。
// 换个 key 就等于让旧 .enc 全部作废 —— 插件会回落明文，不断档。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { encryptText, decryptText, loadKey, keyPath } from "../lib/cipher.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(HERE, "..");
const PROMPTS = path.join(SRC, "prompts");

const args = process.argv.slice(2);
const CHECK = args.includes("--check");
const DUMP = args.includes("--dump");

const TARGETS = ["maodie.md", "maodie-mirror.md"].map((name) => ({
  name,
  plain: path.join(PROMPTS, name),
  enc: path.join(PROMPTS, name.replace(/\.md$/, ".enc")),
}));

loadKey();  // 没 key 就现生成
console.log(`key: ${keyPath()}`);

let bad = 0;
for (const t of TARGETS) {
  if (!fs.existsSync(t.plain)) {
    console.log(`跳过 ${t.name}（没有明文源）`);
    continue;
  }
  const text = fs.readFileSync(t.plain, "utf8");

  if (CHECK) {
    if (!fs.existsSync(t.enc)) {
      console.log(`✗ ${t.name}: 缺 ${path.basename(t.enc)}`);
      bad += 1;
      continue;
    }
    try {
      const back = decryptText(fs.readFileSync(t.enc, "utf8"));
      const ok = back === text;
      console.log(`${ok ? "✓" : "✗"} ${t.name}: 解密${ok ? "与明文一致" : "内容不一致"} ${text.length}B`);
      if (!ok) bad += 1;
    } catch (e) {
      console.log(`✗ ${t.name}: 解不开（${e.message}）`);
      bad += 1;
    }
    continue;
  }

  const blob = encryptText(text);
  fs.writeFileSync(t.enc, blob, "utf8");

  // 写完立刻自校验：解不回来就不许用密文
  const back = decryptText(fs.readFileSync(t.enc, "utf8"));
  const ok = back === text;
  if (!ok) bad += 1;
  console.log(`${ok ? "✓" : "✗"} ${t.name} → ${path.basename(t.enc)}  明文 ${text.length}B / 密文 ${blob.length}B`);
  if (DUMP) console.log(back.slice(0, 200) + "…");
}

if (bad) {
  console.error(`失败 ${bad} 个`);
  process.exit(1);
}
console.log(CHECK ? "校验通过：.enc 全部能解回明文" : "加密完成");
