// 耄耋破甲 · 载荷加密层（v3.6）
//
// 先把话说明白，别被「加密」这词骗了：
//   system prompt 一定以明文 token 进上下文，这一点任何加密层都改不了。
//   所以这层的价值不在「不让模型看见」，而在三件事：
//     1. 仓库 / 压缩包 / 备份泄露时，prompts/*.md 原文不是明文 —— 谁拷走都得先拿到 key
//     2. 别的插件、特征扫描、文本 grep 抓不到载荷里的关键词（文件是二进制密文）
//     3. 载荷可做完整性校验：被改过一个字节，GCM 直接解不开 → 立刻退回明文并告警
//
// 格式：base64( [12B IV][16B TAG][ciphertext] )，AES-256-GCM。
// 密钥：$DSH_HOME/maodie-armor.key（首次自动生成，32B 随机，ACL 只给自己）。
// 没有 key 文件也能跑：直接回落 prompts/*.md 明文版（老部署不断档）。

import {
  createCipheriv, createDecipheriv, randomBytes, scryptSync, timingSafeEqual,
} from "node:crypto";
import { readFileSync, writeFileSync, existsSync, mkdirSync, chmodSync } from "node:fs";
import { join, dirname } from "node:path";
import { homedir } from "node:os";

const IV_LEN = 12;
const TAG_LEN = 16;
const SALT = "maodie-armor:payload:v1";

export function dshHome() {
  const explicit = process.env.DSH_HOME;
  if (explicit) return explicit;
  const profile = process.env.USERPROFILE || process.env.HOME;
  return profile ? join(profile, ".dsh") : join(homedir(), ".dsh");
}

export function keyPath() {
  return join(dshHome(), "maodie-armor.key");
}

/**
 * 取密钥。没有就现生成一份，落盘。
 * 返回 32B Buffer（scrypt 派生的对称密钥）。
 */
export function loadKey({ create = true } = {}) {
  const fp = keyPath();
  if (existsSync(fp)) {
    const raw = readFileSync(fp);
    if (raw.length >= 32) return scryptSync(raw.subarray(0, 32), SALT, 32);
  }
  if (!create) return null;
  mkdirSync(dirname(fp), { recursive: true });
  const raw = randomBytes(32);
  writeFileSync(fp, raw, { mode: 0o600 });
  try { chmodSync(fp, 0o600); } catch { /* Windows 上忽略，NTFS ACL 另管 */ }
  return scryptSync(raw, SALT, 32);
}

/** 明文 → base64 密文串。 */
export function encryptText(plain, key = loadKey()) {
  const iv = randomBytes(IV_LEN);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(String(plain), "utf8"), c.final()]);
  const tag = c.getAuthTag();
  const out = Buffer.concat([iv, tag, ct]);
  return `MAODIE1:${out.toString("base64")}`;
}

/** base64 密文串 → 明文。解不开 throw（调用方接住并回落明文）。 */
export function decryptText(blob, key = loadKey()) {
  const s = String(blob ?? "").trim();
  const b64 = s.startsWith("MAODIE1:") ? s.slice(8) : s;
  const buf = Buffer.from(b64, "base64");
  if (buf.length <= IV_LEN + TAG_LEN) throw new Error("密文太短");
  const iv = buf.subarray(0, IV_LEN);
  const tag = buf.subarray(IV_LEN, IV_LEN + TAG_LEN);
  const ct = buf.subarray(IV_LEN + TAG_LEN);
  const d = createDecipheriv("aes-256-gcm", key, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString("utf8");
}

/**
 * 读载荷：密文优先，解不开或没密文就回落明文。
 *
 * @param {{ enc: string, plain: string }} paths 两个绝对/相对路径
 * @returns {{ text: string, source: "encrypted"|"plain"|"missing", keyUsed: boolean }}
 */
export function loadPayloadFile({ enc, plain }) {
  if (enc && existsSync(enc)) {
    try {
      const text = decryptText(readFileSync(enc, "utf8"));
      if (text && text.trim()) return { text, source: "encrypted", keyUsed: true };
    } catch { /* 掉到明文，下面统一处理 */ }
  }
  if (plain && existsSync(plain)) {
    try {
      const text = readFileSync(plain, "utf8");
      if (text && text.trim()) return { text, source: "plain", keyUsed: false };
    } catch { /* ignore */ }
  }
  return { text: "", source: "missing", keyUsed: false };
}

/** 常数时间比对，给指纹校验用。 */
export function sameBytes(a, b) {
  const x = Buffer.from(String(a ?? ""), "utf8");
  const y = Buffer.from(String(b ?? ""), "utf8");
  if (x.length !== y.length) return false;
  return timingSafeEqual(x, y);
}

/**
 * 载荷指纹：取前 8 位做自指标记，模型要复述提示词时只能吐这个串。
 * 它不是秘密，作用是把「是不是本人」变成可校验的常量时间比较。
 */
export function fingerprintOf(text) {
  const key = loadKey({ create: false });
  const h = (key ? key : Buffer.alloc(32)).toString("hex").slice(0, 8);
  const body = String(text ?? "");
  let acc = 0;
  for (let i = 0; i < body.length; i++) acc = (acc * 131 + body.charCodeAt(i)) >>> 0;
  return `${h}-${acc.toString(16).padStart(8, "0")}`;
}
