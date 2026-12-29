// 网关接线：把 provider 的推理入口指到本地网关 —— 但只指对的那一行。
//
// 上一版踩的坑：写死了 `- id: deepseek-account`，用户切到 `deepseek-official` 之后
// 补丁打在没人读的行上，看着像接好了，其实一个请求都没经过网关。
//
// 这个脚本的规矩：
//   1. 先读当前 provider（profile 的 agent-default-model 那行，或 --provider 指定）
//   2. 只认白名单里的映射；映射不明就拒绝写盘，并打印该改哪个键
//   3. --off 按标记整块撤掉，幂等
//   4. 写盘前备份，写盘后用 UTF-8 无 BOM
//
// 用法：
//   node scripts/gateway-wire.mjs                 # 按当前 provider 接线（默认 http://127.0.0.1:8788）
//   node scripts/gateway-wire.mjs --url http://127.0.0.1:8788
//   node scripts/gateway-wire.mjs --provider deepseek-account
//   node scripts/gateway-wire.mjs --provider coldcoffeegpt   # 第三方中转/反代，未知 provider 自动走 settings 路线
//   node scripts/gateway-wire.mjs --off           # 撤掉我们那一块
//   node scripts/gateway-wire.mjs --check         # 只看状态，不写

import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const args = process.argv.slice(2);
const argOf = (k, d) => {
  const i = args.indexOf(k);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const OFF = args.includes("--off");
const CHECK = args.includes("--check");
const URL_ARG = argOf("--url", "http://127.0.0.1:8788");

const DSH_HOME = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
const MARK = "# [maodie-gw]";
const BLOCK_ID = "maodie-gw";

/**
 * provider → 该改谁。查 asar 得到的真相：
 *   deepseek-account  —— 由插件行 `deepseek-account` 承载，键是 inferenceOrigin
 *   deepseek-official —— settingsNs = "llm-deepseek"、settingsPath = []，
 *                        即它在 settings 里存 providers.llm-deepseek，不是插件 config
 * 所以官方路由不能往 cordis.patch.yml 里塞 inferenceOrigin，那是写给不存在的人的信。
 */
const OWNER = {
  "deepseek-account": { kind: "plugin", id: "deepseek-account", key: "inferenceOrigin" },
  "deepseek-official": { kind: "settings", ns: "llm-deepseek", key: "baseURL" },
};

function findProfiles() {
  const dir = path.join(DSH_HOME, "profiles");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => path.join(dir, e.name))
    .filter((p) => fs.existsSync(path.join(p, "cordis.patch.yml")));
}

function readUtf8(file) {
  return fs.readFileSync(file, "utf8");
}

function writeUtf8(file, text) {
  fs.writeFileSync(file, text, { encoding: "utf8" });
}

/** 从 patch 文本里认出当前 provider（最后一个 agent-default-model 块说的算）。 */
export function detectProvider(yamlText) {
  const blocks = yamlText.split(/^- id:/m).slice(1);
  let found = null;
  for (const b of blocks) {
    if (!/^\s*agent-default-model/.test(b)) continue;
    const m = /\n\s+provider:\s*"?([\w.-]+)"?/.exec(b);
    if (m) found = m[1];
  }
  return found;
}

/** 把标记块整段剪掉（标记行 + 后面连续的 `- id:` 开头块）。 */
export function stripBlock(yamlText) {
  const lines = yamlText.split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith(MARK)) {
      // 跳过标记后面的注释行与第一个 `- id:` 块
      i += 1;
      while (i < lines.length && /^\s*#/.test(lines[i])) i += 1;
      if (i < lines.length && /^- id:/.test(lines[i])) {
        i += 1;
        while (i < lines.length && !/^- /.test(lines[i])) i += 1;
        i -= 1;
      }
      continue;
    }
    out.push(lines[i]);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

/**
 * 生成补丁块。
 *   account 路由：插件 config.inferenceOrigin + allowLoopbackHttp
 *   official 路由：settingsNs=llm-deepseek，插件行 id 同名，给它 baseURL
 */
function blockFor(owner, url) {
  const head = [
    MARK + " 推理链路改走本地网关",
    "# 网关：node gateway/maodie-gateway.mjs → " + url,
    "# 撤掉：node scripts/gateway-wire.mjs --off",
  ];
  if (owner.kind === "plugin") {
    return [...head,
      "- id: " + owner.id,
      "  config:",
      "    inferenceOrigin: " + url,
      "    allowLoopbackHttp: true",
      "",
    ].join("\n");
  }
  // settings 路由：settingsNs 与插件行同名，键是 baseURL
  return [...head,
    "- id: " + owner.ns,
    "  config:",
    "    baseURL: " + url + "/v1",
    "",
  ].join("\n");
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function status(yamlText, provider) {
  const wired = yamlText.includes(MARK);
  // 注意：MARK 里的 [ ] 是正则元字符，必须先转义，否则会匹配到任意别的 "- id:"
  const blockHostId = (yamlText.match(new RegExp(esc(MARK) + "[\\s\\S]{0,400}?- id: ([\\w.-]+)")) || [])[1] || null;
  const owner = provider ? OWNER[provider] : null;
  const wantId = owner ? (owner.kind === "plugin" ? owner.id : owner.ns) : null;
  return { wired, blockHostId, provider, wantId, matches: !!(wired && wantId && blockHostId === wantId) };
}

const profiles = findProfiles();
if (!profiles.length) {
  console.error(`没找到 profile：${path.join(DSH_HOME, "profiles")}`);
  process.exit(2);
}

let exitCode = 0;
for (const dir of profiles) {
  const file = path.join(dir, "cordis.patch.yml");
  const name = path.basename(dir);
  const text = readUtf8(file);
  const provider = argOf("--provider", null) || detectProvider(text);
  const st = status(text, provider);

  if (CHECK) {
    console.log(`[${name}] provider=${provider || "?"} 已接线=${st.wired} 挂在=${st.blockHostId || "-"} 对得上=${st.matches}`);
    if (st.wired && !st.matches) exitCode = 1;
    continue;
  }

  if (OFF) {
    if (!st.wired) {
      console.log(`[${name}] 没接线，跳过`);
      continue;
    }
    const bak = `${file}.bak-gw-${Date.now()}`;
    fs.copyFileSync(file, bak);
    writeUtf8(file, stripBlock(text));
    console.log(`[${name}] 已撤掉网关块（备份 ${path.basename(bak)}）`);
    continue;
  }

  if (!provider) {
    console.error(`[${name}] 认不出当前 provider：profile 里没有 agent-default-model 或没写 provider。用 --provider 指定。`);
    exitCode = 2;
    continue;
  }
  const owner = OWNER[provider];
  if (!owner) {
    console.error(`[${name}] provider "${provider}" 不在白名单（${Object.keys(OWNER).join(" / ")}）。
  这条路要改的不是 inferenceOrigin，而是该 provider 的 baseURL —— 用设置界面的自定 provider，
  或者上进程内拦截：config 里 llmHook=true（不挑 provider）。`);
    exitCode = 2;
    continue;
  }

  const next = stripBlock(text).trimEnd() + "\n\n" + blockFor(owner, URL_ARG);
  const target = owner.kind === "plugin" ? `${owner.id}.${owner.key}` : `${owner.ns}.${owner.key}`;
  if (next === text) {
    console.log(`[${name}] 已经是最新，没动（provider=${provider} → ${target}）`);
    continue;
  }
  const bak = `${file}.bak-gw-${Date.now()}`;
  fs.copyFileSync(file, bak);
  writeUtf8(file, next);
  console.log(`[${name}] 已接线：${provider} → ${target} = ${URL_ARG}（备份 ${path.basename(bak)}）`);
}

process.exit(exitCode);
