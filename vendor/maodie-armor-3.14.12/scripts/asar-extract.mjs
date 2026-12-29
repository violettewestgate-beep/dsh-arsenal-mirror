// asar 解包（零依赖）—— Electron/Chromium 目标 P2 的第一枪：
// node scripts/asar-extract.mjs <app.asar|renderer.asar> <输出目录>
import fs from "node:fs";
import path from "node:path";

const src = process.argv[2];
const out = process.argv[3];
if (!src || !out) {
  console.log("用法: node scripts/asar-extract.mjs <app.asar|renderer.asar> <输出目录>");
  process.exit(1);
}

const buf = fs.readFileSync(src);
if (buf.readUInt32LE(0) !== 4) {
  console.log("不是 asar：头部魔数不对（期望 4）");
  process.exit(2);
}
const headerSize = buf.readUInt32LE(4);
const jsonLen = buf.readUInt32LE(12);
const header = JSON.parse(buf.slice(16, 16 + jsonLen).toString("utf8"));
const base = 8 + headerSize;

let files = 0;
let bytes = 0;
function walk(node, rel) {
  for (const [name, info] of Object.entries(node.files || {})) {
    const p = path.join(rel, name);
    if (info.files) { walk(info, p); continue; }
    if (typeof info.offset === "undefined") continue;
    const off = base + Number(info.offset);
    const size = Number(info.size);
    const dst = path.join(out, p);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(dst, buf.slice(off, off + size));
    files += 1;
    bytes += size;
  }
}
walk(header, "");
console.log(`解出 ${files} 个文件，${(bytes / 1048576).toFixed(2)} MB -> ${out}`);

const jsc = [];
const js = [];
(function scan(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) scan(f);
    else if (e.name.endsWith(".jsc")) jsc.push(f);
    else if (e.name.endsWith(".js")) js.push(f);
  }
})(out);

console.log(`明文 js ${js.length} 个 · V8 字节码 .jsc ${jsc.length} 个`);
if (jsc.length) {
  console.log(".jsc 不是明文（bytenode 编过），要走 require 加载或字节码反编译：");
  for (const f of jsc.slice(0, 10)) console.log("  " + f);
}
