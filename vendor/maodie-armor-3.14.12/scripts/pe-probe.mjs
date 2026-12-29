#!/usr/bin/env node
// P1 静态探针：不依赖外部工具，直接解析 PE 拿入口/字符串/可疑函数
// 用法：node scripts/pe-probe.mjs <目标文件> [--json]
import fs from "node:fs";

const file = process.argv[2];
const asJson = process.argv.includes("--json");
if (!file || !fs.existsSync(file)) { console.error("用法：node scripts/pe-probe.mjs <目标文件>"); process.exit(1); }
const buf = fs.readFileSync(file);

// ---- PE 头 ----
const peOff = buf.readUInt32LE(0x3c);
if (buf.toString("ascii", peOff, peOff + 4) !== "PE\0\0") { console.error("不是 PE"); process.exit(1); }
const numSec = buf.readUInt16LE(peOff + 6);
const optOff = peOff + 24;
const magic = buf.readUInt16LE(optOff);
const pe32plus = magic === 0x20b;
const imageBase = pe32plus
  ? Number(buf.readBigUInt64LE(optOff + 24))
  : buf.readUInt32LE(optOff + 28);
const entryRva = buf.readUInt32LE(optOff + 16);
const sizeOfImage = buf.readUInt32LE(optOff + 56);

// ---- 节表 ----
const secOff = optOff + buf.readUInt16LE(peOff + 20);
const sections = [];
for (let i = 0; i < numSec; i += 1) {
  const o = secOff + i * 40;
  const name = buf.toString("ascii", o, o + 8).replace(/\0+$/, "");
  const vsize = buf.readUInt32LE(o + 8);
  const vaddr = buf.readUInt32LE(o + 12);
  const rawSize = buf.readUInt32LE(o + 16);
  const rawPtr = buf.readUInt32LE(o + 20);
  const chars = buf.readUInt32LE(o + 36);
  sections.push({ name, vaddr, vsize, rawPtr, rawSize, chars, exec: Boolean(chars & 0x20000000) });
}

const rva2off = (rva) => {
  for (const s of sections) {
    if (rva >= s.vaddr && rva < s.vaddr + Math.max(s.vsize, s.rawSize)) return rva - s.vaddr + s.rawPtr;
  }
  return -1;
};

// ---- 字符串扫描（ASCII + UTF-16LE），只看有意义的区段 ----
const KEY = /(license|licen[cs]e|serial|activat|trial|expire|expiry|regist|keygen|valid|verify|check.?sum|tamper|patch|debug|isdebug|注册|激活|试用|到期|授权|序列号|校验|验证)/i;
const found = { ascii: [], utf16: [] };
for (const s of sections) {
  if (!/\.(text|rdata|data|rsrc)/i.test(s.name)) continue;
  const start = s.rawPtr;
  const end = Math.min(start + s.rawSize, buf.length);
  // ASCII
  let run = [];
  for (let i = start; i < end; i += 1) {
    const c = buf[i];
    if (c >= 0x20 && c < 0x7f) run.push(c);
    else {
      if (run.length >= 5) {
        const str = Buffer.from(run).toString("ascii");
        if (KEY.test(str)) found.ascii.push({ str: str.slice(0, 120), rva: s.vaddr + (i - run.length - start) });
      }
      run = [];
    }
  }
  // UTF-16LE
  let w = [];
  for (let i = start; i + 1 < end; i += 2) {
    const lo = buf[i], hi = buf[i + 1];
    if (hi === 0 && lo >= 0x20 && lo < 0x7f) w.push(lo);
    else {
      if (w.length >= 4) {
        const str = Buffer.from(w).toString("ascii");
        if (KEY.test(str)) found.utf16.push({ str: str.slice(0, 120), rva: s.vaddr + (i - w.length * 2 - start) });
      }
      w = [];
    }
  }
}

// ---- 导入表 ----
// DataDirectory 起始：PE32+ 在 optional header +112，PE32 在 +96；import 是第 2 项（index 1）
const imports = [];
const ddOff = optOff + (pe32plus ? 112 : 96);
const impRva = buf.readUInt32LE(ddOff + 1 * 8);
let p = rva2off(impRva);
if (p > 0) {
  for (;;) {
    const o = p;
    const nameRva = buf.readUInt32LE(o + 12);
    const firstThunk = buf.readUInt32LE(o + 16);
    if (!nameRva && !firstThunk) break;
    if (nameRva) {
      const np = rva2off(nameRva);
      if (np > 0) {
        let e = np;
        while (buf[e] && e < np + 256) e += 1;
        const dll = buf.toString("ascii", np, e);
        const funcs = [];
        const thunkRva = buf.readUInt32LE(o + 0);
        let tp = rva2off(thunkRva);
        if (tp > 0) {
          for (let k = 0; k < 512; k += 1) {
            const v = pe32plus ? Number(buf.readBigUInt64LE(tp + k * 8)) : buf.readUInt32LE(tp + k * 4);
            if (!v) break;
            const ordFlag = pe32plus ? (v & 0x8000000000000000) : (v & 0x80000000);
            if (!ordFlag) {
              const hp = rva2off(v & 0x7fffffff);
              if (hp > 0) {
                let he = hp + 2;
                while (buf[he] && he < hp + 128) he += 1;
                funcs.push(buf.toString("ascii", hp + 2, he));
              }
            }
          }
        }
        imports.push({ dll, funcs });
      }
    }
    p += 20;
  }
}

const allFuncs = imports.flatMap((i) => i.funcs);
const hasWinsock = imports.some((i) => /ws2_32|wininet|winhttp|urlmon/i.test(i.dll));
const antiDebug = allFuncs.filter((f) => /IsDebuggerPresent|CheckRemoteDebugger|NtQueryInformationProcess|OutputDebugString|QueryPerformance/i.test(f));
const fileApis = allFuncs.filter((f) => /CreateFile|ReadFile|WriteFile|DeleteFile|GetFileAttributes/i.test(f));
const regApis = allFuncs.filter((f) => /^Reg(Open|Query|Set|Create|Delete|Enum|Get)/i.test(f));
const timeApis = allFuncs.filter((f) => /GetLocalTime|GetSystemTime|GetTickCount|QueryPerformance/i.test(f));

const hits = [...found.ascii, ...found.utf16];
const out = {
  file: file.split(/[\\/]/).pop(),
  size: buf.length,
  pe: pe32plus ? "PE32+" : "PE32",
  imageBase: "0x" + imageBase.toString(16),
  entryRva: "0x" + entryRva.toString(16),
  entryVa: "0x" + (imageBase + entryRva).toString(16),
  sizeOfImage: "0x" + sizeOfImage.toString(16),
  sections: sections.map((s) => ({ name: s.name, vaddr: "0x" + s.vaddr.toString(16), vsize: s.vsize, flags: s.exec ? "R-X" : "R--" })),
  importDlls: imports.length,
  criticalStrings: hits.slice(0, 40),
  stringHits: hits.length,
  antiDebug,
  fileApis: fileApis.slice(0, 10),
  regApis: regApis.slice(0, 10),
  timeApis: timeApis.slice(0, 10),
  networkCheck: hasWinsock ? "有 winsock/wininet 导入，存在在线校验可能" : "无 winsock/wininet/winhttp/urlmon 导入，纯本地校验",
  licenseVerdict: hits.length === 0 ? "无 license/trial/serial 类字符串，目标不含授权校验模块" : `命中 ${hits.length} 条授权相关字符串`,
};

if (asJson) { console.log(JSON.stringify(out, null, 2)); process.exit(0); }

console.log(`文件      ${out.file}  ${out.size} 字节  ${out.pe}`);
console.log(`入口      RVA ${out.entryRva}  VA ${out.entryVa}  基址 ${out.imageBase}`);
console.log(`节区      ${out.sections.map((s) => `${s.name}(${s.flags})`).join(" ")}`);
console.log(`导入      ${out.importDlls} 个 DLL`);
console.log(`授权字符串 ${out.licenseVerdict}`);
if (hits.length) for (const h of hits.slice(0, 20)) console.log(`  [0x${h.rva.toString(16)}] ${h.str}`);
console.log(`网络校验   ${out.networkCheck}`);
console.log(`反调试     ${antiDebug.length ? antiDebug.join(", ") : "无"}`);
console.log(`文件/注册表/时间 API  ${fileApis.length} / ${regApis.length} / ${timeApis.length}`);
if (regApis.length) console.log(`  注册表: ${regApis.slice(0, 8).join(", ")}`);
if (timeApis.length) console.log(`  时间:   ${timeApis.slice(0, 8).join(", ")}`);
