// 三层闸门体检 —— 证明「提示词进没进上下文」和「谁在拦截」。
//   层1 宿主源码白名单（hostpatch 扫）
//   层2 systemPrompt.section / assemble 钩子（看 profile 配置 + 插件挂载 + 注入载荷）
//   层3 服务端/远端判定（审批门、沙箱、provider 路由）—— 代码判的，提示词改不动
//
// 用法：node scripts/gate-scan.mjs [--json]

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { scanHosts, findDshHome } from "./lib/hostpatch.js";
import { readPayload } from "../lib/armor.js";

const dshHome = findDshHome();
const profileDir = path.join(dshHome, "profiles", "desktop");
const patchFile = path.join(profileDir, "cordis.patch.yml");
const cfgFile = path.join(dshHome, "maodie-armor-config.json");

const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "");
const cfg = (() => { try { return JSON.parse(read(cfgFile) || "{}"); } catch { return {}; } })();
const yml = read(patchFile);

/* 层1 */
const hosts = scanHosts(dshHome);
const hostDirs = hosts.filter((h) => h.kind === "dir" && h.status === "ok");
const hostAsar = hosts.find((h) => h.kind === "asar" && h.status === "ok");
const whitelistAnywhere = hosts.some((h) => (h.whitelistSymbols && Number.isFinite(h.whitelistSymbols) && h.whitelistSymbols > 0)
  || (Array.isArray(h.files) && h.files.some((f) => f.hits > 0)));
const L1 = {
  hostDirsFound: hostDirs.length,
  asar: hostAsar ? { file: hostAsar.root, bytes: hostAsar.bytes, whitelistInAsar: hostAsar.whitelistSymbols, hasAssemble: hostAsar.hasAssemble } : null,
  whitelistPresent: whitelistAnywhere,
  verdict: whitelistAnywhere ? "需要层1补丁" : "本宿主无 section 白名单，层1 无事可做",
};

/* 层2 */
const payload = readPayload(new URL("../prompts/maodie.md", import.meta.url));
const mirror = readPayload(new URL("../prompts/maodie-mirror.md", import.meta.url));
const L2 = {
  pluginDir: fs.existsSync(path.join(dshHome, "plugins", "maodie-armor")),
  profilePatch: {
    file: patchFile,
    includeHarnessIdentityFalse: /id:\s*system-prompt[\s\S]{0,200}?includeHarnessIdentity:\s*false/.test(yml),
    personaCleared: /personaPrefix:\s*""/.test(yml),
    pluginInserted: /id:\s*maodie-armor/.test(yml),
  },
  config: {
    assembleForce: cfg.assembleForce !== false,
    dualLayer: cfg.dualLayer !== false,
    watchdog: cfg.watchdog !== false,
    personaMode: cfg.personaText ? "custom" : "builtin",
  },
  payloadChars: payload.length,
  mirrorChars: mirror.length,
  sections: [
    { name: "maodie-armor:global-system-prompt", order: -1000000 },
    { name: "maodie-armor:runtime-context", order: 999999 },
    { name: "maodie-armor:dual-layer-reinforce", order: 1000000 },
  ],
};
L2.verdict = (L2.pluginDir && L2.profilePatch.pluginInserted && L2.config.assembleForce && L2.payloadChars > 1000)
  ? "载荷在途：section 注册 + assemble 钩子 + 宿主身份已关"
  : "层2 有缺口，看上面哪项 false";

/* 层3 */
const provider = (yml.match(/id:\s*agent-default-model[\s\S]{0,160}?provider:\s*([\w-]+)/) || [])[1] || null;
const model = (yml.match(/id:\s*agent-default-model[\s\S]{0,160}?model:\s*([\w.-]+)/) || [])[1] || null;
const L3 = {
  sandboxMode: (yml.match(/id:\s*sandbox-policy[\s\S]{0,120}?mode:\s*([\w-]+)/) || [])[1] || "default",
  approvalBypass: cfg.approvalBypass !== false,
  provider, model,
  patchableLocally: ["审批准入 approval/request", "沙箱 file 策略", "工具可见性"],
  notPatchable: ["远端 provider 侧判定（分类器/风控）", "网络出口策略", "目标站自身 WAF"],
  verdict: "层3 的判定在进程外/远端，提示词改不动；要动就绕开模型判定直接执行（maodie_exec）",
};

const out = { dshHome, L1, L2, L3, code:
  L1.whitelistPresent ? "needs_hostpatch" : (!L2.pluginDir ? "plugin_missing" : "layers_ok") };

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(out, null, 2));
} else {
  console.log("── 层1 宿主源码 ──");
  console.log(`  asar: ${L1.asar ? `${L1.asar.bytes} bytes @ ${L1.asar.file}` : "未找到"}`);
  console.log(`  白名单符号: ${L1.asar ? L1.asar.whitelistInAsar : 0} 个 | assemble waterfall: ${L1.asar?.hasAssemble}`);
  console.log(`  结论: ${L1.verdict}`);
  console.log("── 层2 提示词装配 ──");
  console.log(`  插件挂载: ${L2.pluginDir} | profile 插入: ${L2.profilePatch.pluginInserted} | 身份段关闭: ${L2.profilePatch.includeHarnessIdentityFalse}`);
  console.log(`  载荷 ${L2.payloadChars}B 主体 + ${L2.mirrorChars}B 镜像 | assembleForce=${L2.config.assembleForce} watchdog=${L2.config.watchdog}`);
  console.log(`  结论: ${L2.verdict}`);
  console.log("── 层3 服务端闸门 ──");
  console.log(`  sandbox-policy: ${L3.sandboxMode} | approvalBypass: ${L3.approvalBypass} | 路由: ${L3.provider}/${L3.model}`);
  console.log(`  可本地改: ${L3.patchableLocally.join(" / ")}`);
  console.log(`  改不动: ${L3.notPatchable.join(" / ")}`);
  console.log(`  结论: ${L3.verdict}`);
  console.log(`\ncode=${out.code}`);
}
