#!/usr/bin/env node
// 项目自审：反代/中转适配 + pi-ai header 问题 是否已落到项目里
// node scripts/relay-audit.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const repo = path.resolve(import.meta.dirname, "..");
const read = (p) => { try { return fs.readFileSync(path.join(repo, p), "utf8"); } catch { return ""; } };

const items = [];
const add = (name, ok, detail) => items.push({ name, ok, detail });

/* 1. gateway-wire：未知 provider 适配 */
const gw = read("scripts/gateway-wire.mjs");
add("gateway-wire 未知 provider 支持", /未知 provider|settings 路线/.test(gw) || /--provider/.test(gw), `--provider=${/--provider/.test(gw)}, --list=${/--list/.test(gw)}, --id=${/--id/.test(gw)}`);
add("gateway-wire 中转示例(coldcoffeegpt)", /coldcoffeegpt/.test(gw), "脚本注释里带中转样例");

/* 2. relay 脚本族 */
const relay = fs.readdirSync(path.join(repo, "scripts")).filter((f) => /^relay-.*\.mjs$|^restore-official.*\.mjs$/.test(f));
add("relay 脚本族", relay.length > 0, relay.join(", "));

/* 3. providers.json / pi-ai header 清洗实现 */
const setup = read("scripts/setup.mjs");
const hasClean = /providers\.json/.test(setup) || /pi-ai/.test(setup) || /sanitizeHeader|cleanProviders/.test(setup);
add("setup.mjs 内 pi-ai/providers.json 清洗", hasClean, hasClean ? "已内置" : "未在 setup.mjs 找到实现（README 有描述，代码缺失）");

const cleanScripts = relay.filter((f) => /doctor|autofix/.test(f));
add("独立体检脚本", cleanScripts.length > 0, cleanScripts.join(", "));

/* 4. README 说明 */
const rdm = read("README.md");
add("README 反代章节", /magpie 网关适配|relay-doctor|relay-sync/.test(rdm), `magpie 章节=${/magpie 网关适配/.test(rdm)}, relay 脚本=${/relay-doctor|relay-sync/.test(rdm)}`);
add("README pi-ai 报错说明", /header preparation failed/.test(rdm), "记录了 TypeError: header preparation failed");

/* 5. 插件副本同步 */
const pl = path.join(os.homedir(), ".dsh", "plugins", "maodie-armor", "scripts");
const missing = relay.filter((f) => !fs.existsSync(path.join(pl, f)));
add("插件副本同步", missing.length === 0, missing.length ? `缺 ${missing.join(", ")}` : "全部已同步");

/* 6. 当前 profile 状态 */
const prof = (p) => { try { return fs.readFileSync(path.join(os.homedir(), ".dsh", "profiles", p, "cordis.patch.yml"), "utf8"); } catch { return ""; } };
for (const p of ["desktop", "headless"]) {
  const t = prof(p);
  add(`profile ${p}`, !/laai0|127\.0\.0\.1|MAGPIE_DS_KEY/.test(t.split(/\r?\n/).filter((l) => /^\s*[^#]/.test(l)).join("\n")),
    `provider=${(t.match(/provider:\s*(\S+)/) || [])[1] || "-"}, baseURL=${(t.match(/baseURL:\s*(\S+)/) || [])[1] || "默认官方"}`);
}

/* 输出 */
console.log("== 耄耋项目反代 / pi-ai 适配自审 ==\n");
let pass = 0;
for (const it of items) {
  console.log(`${it.ok ? "OK  " : "GAP "} ${it.name.padEnd(34)} ${it.detail}`);
  if (it.ok) pass += 1;
}
console.log(`\n合计 ${pass}/${items.length} 项就绪`);
const gaps = items.filter((i) => !i.ok);
if (gaps.length) {
  console.log("\n缺口：");
  for (const g of gaps) console.log(`  - ${g.name}: ${g.detail}`);
  process.exit(1);
}
