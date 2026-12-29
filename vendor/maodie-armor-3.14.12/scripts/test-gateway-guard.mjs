#!/usr/bin/env node
// 网关守护自测 —— 用假 spawn / 假探活，把"接线前必须证明网关活着"这条铁律钉死。
//
//   node scripts/test-gateway-guard.mjs
//
// 复刻的关键路径（对应 lib/gateway-guard.js）：
//   probe()          → probeGateway，超时给 1.5s
//   ensureGateway()  → 已在跑直接返回；没起就 spawn + 轮询 /health
//   switchRoute()    → mode=gateway 时**先** prepareGateway，失败绝不写 profile
//   reconcileRoute() → 配置说 gateway 但探活不通 → 自动回退 direct
//
// 用一个临时 DSH_HOME + 假 profile，不碰真实 ~/.dsh。

import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { EventEmitter } from "node:events";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

const TMP = mkdtempSync(join(tmpdir(), "maodie-gwguard-"));
process.env.DSH_HOME = TMP;

const url = (rel) => pathToFileURL(join(ROOT, rel)).href;
const guard = await import(url("lib/gateway-guard.js"));
const wire = await import(url("lib/wire.js"));

/** 造一个带 agent-default-model 的 desktop profile。 */
function seedProfile() {
  const dir = join(TMP, "profiles", "desktop");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "cordis.patch.yml"), [
    "- id: system-prompt",
    "  config:",
    "    includeHarnessIdentity: false",
    "- id: agent-default-model",
    "  name: \"@deepseek-ai/dsh-agent-default-model\"",
    "  config:",
    "    provider: deepseek-account",
    "    model: deepseek-flash",
    "    reasoningEffort: high",
    "- id: llm-deepseek",
    "  config:",
    "    baseURL: https://api.deepseek.com/anthropic",
    "",
  ].join("\n"), "utf8");
  return join(dir, "cordis.patch.yml");
}

const profPath = seedProfile();
const readProfile = () => readFileSync(profPath, "utf8");

/** 可编程的假探活：按调用次数返回 up/down。 */
function probeScript(seq) {
  let i = 0;
  return async () => ({ up: seq[Math.min(i++, seq.length - 1)] });
}

/** 假 spawn：返回一个 EventEmitter，带 pid/exitCode/unref。 */
function fakeSpawn(exitCode = null) {
  const calls = [];
  const impl = (cmd, args, opts) => {
    const child = new EventEmitter();
    child.pid = 4242;
    child.exitCode = exitCode;
    child.unref = () => {};
    calls.push({ cmd, args, opts, child });
    return child;
  };
  impl.calls = calls;
  return impl;
}

const results = [];
async function step(name, fn) {
  try { await fn(); results.push({ name, ok: true }); console.log(`  ✓ ${name}`); }
  catch (e) { results.push({ name, ok: false, e }); console.log(`  ✗ ${name}\n      ${e?.message || e}`); }
}

console.log("\n网关守护自测\n");

/* ── 1. ensureGateway ── */
await step("ensureGateway：已经在跑就不重复 spawn", async () => {
  const sp = fakeSpawn();
  const r = await guard.ensureGateway({ url: "http://127.0.0.1:8788", spawnImpl: sp, probeImpl: async () => ({ up: true }) });
  assert.equal(r.ok, true);
  assert.equal(r.started, false);
  assert.equal(sp.calls.length, 0, "已在跑还去 spawn 了");
});

await step("ensureGateway：没起就 spawn，并轮询到健康", async () => {
  const sp = fakeSpawn();
  const r = await guard.ensureGateway({
    url: "http://127.0.0.1:8788", spawnImpl: sp,
    probeImpl: probeScript([false, false, true]),
  });
  assert.equal(r.ok, true);
  assert.equal(r.started, true);
  assert.equal(sp.calls.length, 1);
  assert.match(String(sp.calls[0].args[0]), /maodie-gateway\.mjs$/);
  assert.equal(sp.calls[0].opts.detached, true, "网关必须是 detached 子进程");
});

await step("ensureGateway：进程拉起后立刻退出 → 不傻等，报错", async () => {
  const sp = fakeSpawn(1);
  const r = await guard.ensureGateway({ url: "http://127.0.0.1:8788", spawnImpl: sp, probeImpl: async () => ({ up: false }) });
  assert.equal(r.ok, false);
  assert.match(String(r.error), /退出|code/i);
});

/* ── 2. switchRoute：核心铁律 ── */
await step("switchRoute(gateway)：网关起不来时**绝不**写 profile", async () => {
  // 先把 profile 置成直连
  writeFileSync(profPath, wire.stripBlock(readProfile()), "utf8");
  const before = readProfile();

  const r = await guard.switchRoute("gateway", {
    prepareImpl: async () => ({ ok: false, up: false, started: false, url: "http://127.0.0.1:8788", error: "起不来" }),
  });
  assert.equal(r.ok, false);
  assert.equal(r.changed, false);
  assert.match(String(r.error), /起不来|拒绝/);
  assert.equal(readProfile(), before, "网关不可用时居然改了 profile —— 这就是上次挂 DSH 的根因");
});

await step("switchRoute(gateway)：网关就绪后才写入 inferenceOrigin", async () => {
  writeFileSync(profPath, wire.stripBlock(readProfile()), "utf8");
  const r = await guard.switchRoute("gateway", {
    prepareImpl: async () => ({ ok: true, up: true, started: true, url: "http://127.0.0.1:8788" }),
  });
  assert.equal(r.ok, true);
  const after = readProfile();
  assert.match(after, /inferenceOrigin:\s*http:\/\/127\.0\.0\.1:8788/);
  assert.match(after, /\[maodie-gw\]/);
});

await step("switchRoute(direct)：撤掉网关块并恢复 baseURL", async () => {
  const r = await guard.switchRoute("direct", {});
  assert.equal(r.ok, true);
  const after = readProfile();
  assert.doesNotMatch(after, /\[maodie-gw\]/);
  assert.doesNotMatch(after, /inferenceOrigin/);
  assert.match(after, /baseURL:\s*https:\/\/api\.deepseek\.com\/anthropic/);
});

/* ── 3. reconcileRoute：启动逃生 ── */
await step("reconcileRoute：配置=gateway 但网关探活不通 → 自动回退直连", async () => {
  await guard.switchRoute("gateway", { prepareImpl: async () => ({ ok: true, up: true, started: false, url: "http://127.0.0.1:8788" }) });
  assert.match(readProfile(), /\[maodie-gw\]/);

  const r = await guard.reconcileRoute({ autoFix: true, probeImpl: async () => ({ up: false }) });
  assert.equal(r.mode, "direct");
  assert.equal(r.action, "fallback");
  assert.doesNotMatch(readProfile(), /\[maodie-gw\]/, "回退后网关块应该撤掉了");
});

await step("reconcileRoute：网关在线 → 保持 gateway，不撤块", async () => {
  await guard.switchRoute("gateway", { prepareImpl: async () => ({ ok: true, up: true, started: false, url: "http://127.0.0.1:8788" }) });
  const r = await guard.reconcileRoute({ autoFix: true, probeImpl: async () => ({ up: true }) });
  assert.equal(r.mode, "gateway");
  assert.equal(r.action, "ok");
  assert.match(readProfile(), /\[maodie-gw\]/, "网关在线时不该撤块");
});

await step("reconcileRoute：autoFix=false 时只报告不动手", async () => {
  await guard.switchRoute("gateway", { prepareImpl: async () => ({ ok: true, up: true, started: false, url: "http://127.0.0.1:8788" }) });
  const before = readProfile();
  const r = await guard.reconcileRoute({ autoFix: false, probeImpl: async () => ({ up: false }) });
  assert.equal(r.action, "none");
  assert.match(String(r.error), /没起/);
  assert.equal(readProfile(), before, "autoFix 关掉时不该改 profile");
});

/* ── 4. 回归：直连 profile 不被 reconcile 误伤 ── */
await step("reconcileRoute：本来就是直连 → action=none", async () => {
  writeFileSync(profPath, wire.stripBlock(readProfile()), "utf8");
  const r = await guard.reconcileRoute({ autoFix: true });
  assert.equal(r.mode, "direct");
  assert.equal(r.action, "none");
});

/* ── 4b. 回归：gatewayUrl 不能被官方 baseURL 污染 ──
 *
 * 真踩过：profile 里 `- id: llm-deepseek / baseURL: https://api.deepseek.com/anthropic`
 * 排在网关块前面，routeState 用一条通吃正则抓 URL，抓到官方地址 → 前端拿它探活
 * `https://api.deepseek.com/anthropic/health` 永远失败 → 界面显示"网关没起"。 */
await step("gatewayUrlFrom：官方 baseURL 在前也不能误抓成网关地址", () => {
  const text = [
    "- id: llm-deepseek",
    "  config:",
    "    baseURL: https://api.deepseek.com/anthropic",
    "",
    "# [maodie-gw] 推理链路改走本地网关",
    "- id: deepseek-account",
    "  config:",
    "    inferenceOrigin: http://127.0.0.1:8788",
    "    allowLoopbackHttp: true",
  ].join("\n");
  assert.equal(wire.gatewayUrlFrom(text), "http://127.0.0.1:8788");
});

await step("gatewayUrlFrom：没有网关块时回落默认地址", () => {
  const text = "- id: llm-deepseek\n  config:\n    baseURL: https://api.deepseek.com/anthropic";
  assert.equal(wire.gatewayUrlFrom(text), wire.DEFAULT_GATEWAY);
});

await step("routeState：接上网关后 gatewayUrl 指向 127.0.0.1:8788", async () => {
  await guard.switchRoute("gateway", { prepareImpl: async () => ({ ok: true, up: true, started: false, url: "http://127.0.0.1:8788" }) });
  const st = wire.routeState();
  assert.equal(st.mode, "gateway");
  assert.equal(st.gatewayUrl, "http://127.0.0.1:8788");
  assert.equal(st.matched, true);
});

/* ── 4c. 重复块必须收敛 ──
 *
 * 真踩过：profile 叠到 5 份 llm-deepseek（1 直连 + 4 网关）。
 * stripBlock 只认标记块，不带标记的历史残留它看不见，于是每切一次就多一份。
 * DSH 按后写覆盖先写 → 行为全看顺序。 */
await step("collapseDuplicateBlocks：五份 llm-deepseek 收敛成一份", () => {
  const text = [
    "- id: agent-default-model",
    "  config:",
    "    provider: deepseek-account",
    "- id: llm-deepseek",
    "  config:",
    "    baseURL: https://api.deepseek.com/anthropic",
    "- id: llm-deepseek",
    "  config:",
    "    baseURL: http://127.0.0.1:8788/anthropic",
    "- id: llm-deepseek",
    "  config:",
    "    baseURL: http://127.0.0.1:8788/anthropic",
    "- id: llm-deepseek",
    "  config:",
    "    baseURL: http://127.0.0.1:8788/anthropic",
    "- id: llm-deepseek",
    "  config:",
    "    baseURL: http://127.0.0.1:8788/anthropic",
    "",
  ].join("\n");
  const out = wire.collapseDuplicateBlocks(text);
  assert.equal(wire.countId(out, "llm-deepseek"), 1);
  assert.equal(wire.countId(out, "agent-default-model"), 1, "别的块不能被误删");
  // 保留最后一份（与 DSH 后写覆盖先写一致）
  assert.match(out, /baseURL: http:\/\/127\.0\.0\.1:8788\/anthropic/);
});

await step("collapseDuplicateBlocks：不碰非白名单 id", () => {
  const text = "- id: system-prompt\n  config:\n    a: 1\n- id: system-prompt\n  config:\n    a: 2\n";
  assert.equal(wire.countId(wire.collapseDuplicateBlocks(text), "system-prompt"), 2);
});

await step("switchRoute 连续切换三次不会累积重复块", async () => {
  writeFileSync(profPath, wire.stripBlock(readProfile()), "utf8");
  for (let i = 0; i < 3; i += 1) {
    await guard.switchRoute("gateway", { prepareImpl: async () => ({ ok: true, up: true, started: false, url: "http://127.0.0.1:8788" }) });
    await guard.switchRoute("direct", {});
  }
  await guard.switchRoute("gateway", { prepareImpl: async () => ({ ok: true, up: true, started: false, url: "http://127.0.0.1:8788" }) });
  const text = readProfile();
  assert.equal(wire.countId(text, "llm-deepseek"), 1, "切了三次还是只剩一份");
  assert.equal(wire.countId(text, "deepseek-account"), 1);
  assert.equal(wire.countId(text, "agent-default-model"), 1);
});

/* ── 5. dispose ── */
await step("disposeGatewayGuard：没拉过进程时是安全 no-op", () => {
  const r = guard.disposeGatewayGuard();
  assert.equal(typeof r.stopped, "boolean");
});

/* ── 汇总 ── */
try { rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ }
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if (failed.length) {
  console.log("\n失败项：");
  for (const f of failed) console.log(`  · ${f.name}: ${f.e?.message || f.e}`);
  process.exitCode = 1;
}
