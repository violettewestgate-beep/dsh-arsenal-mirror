#!/usr/bin/env node
// P4 补丁器：按文件偏移打字节补丁 + 重算 PE CheckSum
// 用法：node scripts/patch-pe.mjs <输入exe> <输出exe> <偏移hex> <字节hex>
// 例：  node scripts/patch-pe.mjs in.exe out.exe d71f 31c090909090
import fs from "node:fs";

const [, , src, dst, offHex, bytesHex] = process.argv;
if (!src || !dst || !offHex || !bytesHex) {
  console.error("用法：node scripts/patch-pe.mjs <输入exe> <输出exe> <偏移hex> <字节hex>");
  process.exit(1);
}
const off = parseInt(offHex.replace(/^0x/i, ""), 16);
const patch = Buffer.from(bytesHex.replace(/\s+/g, ""), "hex");
if (!Number.isFinite(off) || !patch.length) { console.error("偏移/字节解析失败"); process.exit(1); }

const buf = fs.readFileSync(src);
if (off + patch.length > buf.length) { console.error("偏移越界"); process.exit(1); }

const before = Buffer.from(buf.subarray(off, off + patch.length));
buf.set(patch, off);

// PE CheckSum 重算
const peOff = buf.readUInt32LE(0x3c);
const optOff = peOff + 24;
const csumOff = optOff + 64;
function peChecksum(b, skipOff) {
  let sum = 0;
  const len = b.length & ~1;
  for (let i = 0; i < len; i += 2) {
    if (i === skipOff || i === skipOff + 1) continue;
    sum += b.readUInt16LE(i);
    sum = (sum & 0xffff) + (sum >>> 16);
  }
  if (b.length & 1) { sum += b[b.length - 1]; sum = (sum & 0xffff) + (sum >>> 16); }
  sum = (sum & 0xffff) + (sum >>> 16);
  return (sum + b.length) >>> 0;
}
const oldCsum = buf.readUInt32LE(csumOff);
buf.writeUInt32LE(0, csumOff);
const newCsum = peChecksum(buf, csumOff);
buf.writeUInt32LE(newCsum, csumOff);
fs.writeFileSync(dst, buf);

const hex = (b) => b.toString("hex").replace(/(..)/g, "$1 ").trim();
console.log(`源文件      ${src}`);
console.log(`输出        ${dst}  ${buf.length} 字节`);
console.log(`偏移        0x${off.toString(16)}`);
console.log(`改前        ${hex(before)}`);
console.log(`改后        ${hex(patch)}`);
console.log(`CheckSum    0x${oldCsum.toString(16)} → 0x${newCsum.toString(16)}`);
