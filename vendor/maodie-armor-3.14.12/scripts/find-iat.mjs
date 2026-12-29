#!/usr/bin/env node
// P3 用：定位某个导入函数的所有间接调用点
// 用法：node scripts/find-iat.mjs <exe> <API名> [更多API...]
// 原理：解析 PE 导入表拿到 IAT 槽位 VA，再扫 .text 里 call/jmp qword ptr [rip+disp] 指向该槽的指令
import fs from "node:fs";

const file = process.argv[2];
const apis = process.argv.slice(3);
if (!file || !apis.length) {
  console.error("用法：node scripts/find-iat.mjs <exe> <API名> [更多API...]");
  process.exit(1);
}
const buf = fs.readFileSync(file);
const peOff = buf.readUInt32LE(0x3c);
if (buf.toString("ascii", peOff, peOff + 4) !== "PE\0\0") { console.error("不是 PE"); process.exit(1); }
const numSec = buf.readUInt16LE(peOff + 6);
const optOff = peOff + 24;
const magic = buf.readUInt16LE(optOff);
const pe32plus = magic === 0x20b;
const imageBase = pe32plus ? Number(buf.readBigUInt64LE(optOff + 24)) : buf.readUInt32LE(optOff + 28);
const secOff = optOff + buf.readUInt16LE(peOff + 20);
const sections = [];
for (let i = 0; i < numSec; i += 1) {
  const o = secOff + i * 40;
  sections.push({
    name: buf.toString("ascii", o, o + 8).replace(/\0+$/, ""),
    vaddr: buf.readUInt32LE(o + 12),
    vsize: buf.readUInt32LE(o + 8),
    rawPtr: buf.readUInt32LE(o + 20),
    rawSize: buf.readUInt32LE(o + 16),
  });
}
const rva2off = (rva) => {
  for (const s of sections) {
    if (rva >= s.vaddr && rva < s.vaddr + Math.max(s.vsize, s.rawSize)) return rva - s.vaddr + s.rawPtr;
  }
  return -1;
};
const cstr = (rva) => {
  const p = rva2off(rva);
  if (p < 0) return "";
  let e = p;
  while (buf[e] && e < p + 256) e += 1;
  return buf.toString("ascii", p, e);
};

// 解析导入表，建 name -> IAT VA 映射
const wanted = new Map(apis.map((a) => [a.toLowerCase(), a]));
const found = new Map();
const ddOff = optOff + (pe32plus ? 112 : 96);
let p = rva2off(buf.readUInt32LE(ddOff + 1 * 8));
if (p > 0) {
  for (;;) {
    const nameRva = buf.readUInt32LE(p + 12);
    const firstThunk = buf.readUInt32LE(p + 16);
    if (!nameRva && !firstThunk) break;
    const dll = cstr(nameRva);
    const thunkRva = buf.readUInt32LE(p + 0);
    let tp = rva2off(thunkRva || firstThunk);
    if (tp > 0) {
      for (let k = 0; k < 1024; k += 1) {
        const v = pe32plus ? Number(buf.readBigUInt64LE(tp + k * 8)) : buf.readUInt32LE(tp + k * 4);
        if (!v) break;
        const ord = pe32plus ? (v & 0x8000000000000000) : (v & 0x80000000);
        const slotVa = imageBase + firstThunk + k * (pe32plus ? 8 : 4);
        if (!ord) {
          const hp = rva2off(v & 0x7fffffff);
          if (hp > 0) {
            let he = hp + 2;
            while (buf[he] && he < hp + 128) he += 1;
            const fn = buf.toString("ascii", hp + 2, he);
            const key = fn.toLowerCase();
            if (wanted.has(key) && !found.has(key)) found.set(key, { dll, fn, iatVa: slotVa });
          }
        }
      }
    }
    p += 20;
  }
}

for (const a of apis) {
  const hit = found.get(a.toLowerCase());
  if (!hit) { console.log(`${a}: 不在导入表里（可能是延迟加载或 GetProcAddress 动态取）`); continue; }
  console.log(`${hit.fn}  ← ${hit.dll}  IAT VA 0x${hit.iatVa.toString(16)}`);
}

// 在 .text 里扫 call/jmp qword ptr [rip+disp]
const text = sections.find((s) => /\.text/i.test(s.name));
if (!text) process.exit(0);
const base = text.rawPtr;
const end = Math.min(base + text.rawSize, buf.length);
const results = new Map();
for (let i = base; i < end - 6; i += 1) {
  // ff 15 disp32 = call qword ptr [rip+disp32]
  if (buf[i] === 0xff && (buf[i + 1] === 0x15 || buf[i + 1] === 0x25)) {
    const disp = buf.readInt32LE(i + 2);
    const insnRva = text.vaddr + (i - base);
    const target = imageBase + insnRva + 6 + disp;
    for (const [key, info] of found) {
      if (info.iatVa === target) {
        if (!results.has(key)) results.set(key, []);
        results.get(key).push({ va: imageBase + insnRva, rva: insnRva, fileOff: i, kind: buf[i + 1] === 0x15 ? "call" : "jmp" });
      }
    }
  }
}

console.log("");
for (const [key, sites] of results) {
  const info = found.get(key);
  console.log(`${info.fn}  调用点 ${sites.length} 处：`);
  for (const s of sites) {
    console.log(`  VA 0x${s.va.toString(16)}  RVA 0x${s.rva.toString(16)}  file offset 0x${s.fileOff.toString(16)}  (${s.kind})`);
  }
}
if (!results.size) console.log("没找到间接调用点（可能走注册表/函数指针表）");
