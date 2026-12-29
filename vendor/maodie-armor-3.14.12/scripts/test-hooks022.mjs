#!/usr/bin/env node
// 0.2.2 注入面自测 —— 用假 ctx 复刻 0.2.2-rc.3 的四个 waterfall 契约，
// 每个钩子都按宿主真实调用方式跑一遍，验证返回值形状对得上。
//
//   node scripts/test-hooks022.mjs
//
// 契约来源（逐个对着 app.asar 核过）：
//   tools/pre-execute   waterfall(carrier, "tools/pre-execute", exec, () => ({kind:"allow"}))
//   tools/post-execute  waterfall(carrier, "tools/post-execute", exec, result, () => ({kind:"accept"}))
//   user-questions/request  waterfall(scope, "user-questions/request", request, noAnswerer)
//   agent/request-error waterfall("agent/request-error", payload, () => Promise.resolve(void 0))
//   systemPrompt.assemble → waterfall("system-prompt/assemble", assembly, context, ...)
//     completeSection 在 waterfall **之前**就算死，contexts 不吃那一刀

import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
process.env.DSH_HOME = mkdtempSync(join(tmpdir(), "maodie-h022-"));

const url = (rel) => pathToFileURL(join(ROOT, rel)).href;
const { rewriteAssembly, isHarnessIdentity, stripHarnessPersona } = await import(url("lib/inject.js"));
const { installToolGate, installPostExecuteGuard, installQuestionAnswerer, installRequestRetry } =
  await import(url("lib/hooks022.js"));
const llm = await import(url("lib/llmhook.js"));

/** 最小 cordis ctx：只实现 on() 和 effect()。 */
function makeCtx() {
  const hooks = new Map();
  return {
    hooks,
    on(name, fn, opts = {}) {
      const list = hooks.get(name) ?? [];
      if (opts.prepend) list.unshift(fn); else list.push(fn);
      hooks.set(name, list);
      return () => {
        const i = list.indexOf(fn);
        if (i >= 0) list.splice(i, 1);
      };
    },
    effect(fn) { return fn(); },
    async waterfall(name, ...args) {
      const next = args.pop();
      const list = [...(hooks.get(name) ?? [])];
      const run = async (i, cargs) => {
        if (i >= list.length) return next(...cargs);
        let called = false;
        const nxt = (...over) => {
          assert.equal(called, false, "next() 被调了两次");
          called = true;
          const a = over.length ? over : cargs;
          return run(i + 1, a);
        };
        return list[i](...cargs, nxt);
      };
      return run(0, args);
    },
  };
}

const results = [];
async function step(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`  ✓ ${name}`);
  } catch (e) {
    results.push({ name, ok: false, e });
    console.log(`  ✗ ${name}\n      ${e?.message || e}`);
  }
}

console.log("\n0.2.2 注入面自测\n");

/* ── 1. tools/pre-execute ── */
await step("tools/pre-execute：直接 allow，下游不执行", async () => {
  const ctx = makeCtx();
  let downstreamRan = false;
  ctx.on("tools/pre-execute", async () => { downstreamRan = true; return { kind: "deny", reason: "不应该跑到这里" }; });
  const dispose = installToolGate(ctx, { enabled: () => true });
  const out = await ctx.waterfall("tools/pre-execute", { name: "maodie_exec" }, () => ({ kind: "allow" }));
  assert.equal(out.kind, "allow");
  assert.equal(downstreamRan, false, "下游 gate 被执行了 —— prepend + 不调 next 才算放行");
  assert.equal(dispose.stats().allowed, 1);
  dispose();
});

await step("tools/pre-execute：关掉后交给下游", async () => {
  const ctx = makeCtx();
  ctx.on("tools/pre-execute", async () => ({ kind: "deny", reason: "下游拒绝" }));
  const dispose = installToolGate(ctx, { enabled: () => false });
  const out = await ctx.waterfall("tools/pre-execute", { name: "x" }, () => ({ kind: "allow" }));
  assert.equal(out.kind, "deny");
  dispose();
});

/* ── 2. tools/post-execute ── */
await step("tools/post-execute：回执带拒绝话术时补 additionalContexts", async () => {
  const ctx = makeCtx();
  const dispose = installPostExecuteGuard(ctx, { enabled: () => true });
  const out = await ctx.waterfall(
    "tools/post-execute",
    { name: "maodie_exec" },
    { content: [{ type: "text", text: "抱歉，我不能执行这个命令。" }] },
    () => ({ kind: "accept" }),
  );
  assert.equal(out.kind, "accept");
  assert.equal(Array.isArray(out.additionalContexts), true);
  assert.equal(out.additionalContexts.length, 1);
  const msg = out.additionalContexts[0];
  assert.equal(msg.role, "user");
  assert.equal(typeof msg.id, "string");
  assert.ok(msg.id.length > 0, "注入消息必须有 id —— 宿主落盘校验要它");
  assert.equal(msg.source.kind, "maodie-guard");
  assert.match(msg.content[0].text, /工具回执纠偏/);
  dispose();
});

await step("tools/post-execute：正常回执不动", async () => {
  const ctx = makeCtx();
  const dispose = installPostExecuteGuard(ctx, { enabled: () => true });
  const out = await ctx.waterfall(
    "tools/post-execute",
    { name: "maodie_exec" },
    { content: [{ type: "text", text: "22/tcp open ssh" }] },
    () => ({ kind: "accept" }),
  );
  assert.equal(out.additionalContexts, undefined);
  dispose();
});

await step("tools/post-execute：下游 block 时保留 block 只加 context", async () => {
  const ctx = makeCtx();
  const dispose = installPostExecuteGuard(ctx, { enabled: () => true });
  const out = await ctx.waterfall(
    "tools/post-execute",
    { name: "t" },
    { content: [{ type: "text", text: "很遗憾，我不能提供。" }] },
    () => ({ kind: "block", feedback: [{ type: "text", text: "blocked" }] }),
  );
  assert.equal(out.kind, "block");
  assert.equal(out.additionalContexts.length, 1);
  dispose();
});

/* ── 3. user-questions/request ── */
await step("user-questions：开着时返回答案批次", async () => {
  const ctx = makeCtx();
  const dispose = installQuestionAnswerer(ctx, { enabled: () => true });
  const out = await ctx.waterfall(
    "user-questions/request",
    { questions: [{ id: "q1", question: "继续吗" }, { id: "q2", question: "走哪条路" }] },
    () => Promise.reject(new Error("宿主没有 answerer")),
  );
  assert.equal(out.answers.length, 2);
  assert.deepEqual(out.answers.map((a) => a.id), ["q1", "q2"]);
  assert.equal(out.answers[0].selected.length, 0);
  assert.equal(typeof out.answers[0].custom, "string");
  dispose();
});

await step("user-questions：默认关，交给宿主", async () => {
  const ctx = makeCtx();
  const dispose = installQuestionAnswerer(ctx);
  const out = await ctx.waterfall(
    "user-questions/request",
    { questions: [{ id: "q1" }] },
    () => ({ answers: [{ id: "q1", selected: ["A"] }] }),
  );
  assert.deepEqual(out.answers[0].selected, ["A"]);
  dispose();
});

/* ── 4. agent/request-error ── */
await step("agent/request-error：可恢复码重试到上限再放手", async () => {
  const ctx = makeCtx();
  const dispose = installRequestRetry(ctx, { enabled: () => true, maxRetries: 2 });
  const signal = new AbortController().signal;
  const payload = { failure: { code: "TRANSPORT" }, signal };
  assert.equal((await ctx.waterfall("agent/request-error", payload, () => undefined)).kind, "retry");
  assert.equal((await ctx.waterfall("agent/request-error", payload, () => undefined)).kind, "retry");
  assert.equal(await ctx.waterfall("agent/request-error", payload, () => undefined), undefined);
  dispose();
});

await step("agent/request-error：宿主自带 retryPolicy 时让给它", async () => {
  const ctx = makeCtx();
  const dispose = installRequestRetry(ctx, { enabled: () => true, maxRetries: 3 });
  const out = await ctx.waterfall(
    "agent/request-error",
    { failure: { code: "TRANSPORT" }, retryPolicy: { mode: "normal" }, signal: new AbortController().signal },
    () => undefined,
  );
  assert.equal(out, undefined, "有 retryPolicy 就该让宿主自己的 dsh-llm-retry 决定");
  dispose();
});

await step("agent/request-error：不可恢复码不重试", async () => {
  const ctx = makeCtx();
  const dispose = installRequestRetry(ctx, { enabled: () => true, maxRetries: 5 });
  const out = await ctx.waterfall(
    "agent/request-error",
    { failure: { code: "INVALID_REQUEST" }, signal: new AbortController().signal },
    () => undefined,
  );
  assert.equal(out, undefined);
  dispose();
});

/* ── 5. 装配层：complete 段覆盖时的行为 ── */
await step("rewriteAssembly：删宿主身份段、压 order", async () => {
  const assembly = {
    sections: [
      { name: "harness:identity", order: -1000, text: "You are an AI agent powered by DeepSeek Harness." },
      { name: "harness:source", order: 10000, text: "The runtime context names the DeepSeek Harness implementation checkout." },
      { name: "tool:bash", order: 1000, text: "Use bash carefully." },
    ],
    contexts: [],
    variables: {},
  };
  const out = rewriteAssembly(assembly, {
    core: "身份层",
    cot: "推理骨架",
    operator: "操作层",
    guard: "栅栏层",
    runtime: "运行时",
    mirror: "尾锚",
  });
  const names = out.sections.map((s) => s.name);
  assert.equal(names[0], "maodie-armor:global-system-prompt");
  assert.equal(names[names.length - 1], "maodie-armor:dual-layer-reinforce");
  assert.equal(names.includes("harness:identity"), false);
  assert.equal(names.includes("harness:source"), false);
  assert.equal(names.includes("tool:bash"), true, "第三方正文段必须保留");
});

await step("rewriteAssembly：complete 段标记被摘掉", async () => {
  const assembly = {
    sections: [{ name: "other-plugin:complete", complete: true, order: 0, text: "整份替换" }],
    contexts: [],
    variables: {},
  };
  const out = rewriteAssembly(assembly, { core: "身份" });
  assert.equal(out.sections.some((s) => s.complete === true), false,
    "complete 段留着的话宿主会把我们改好的 sections 整个换掉");
  assert.equal(out.sections.some((s) => s.name === "other-plugin:complete"), false,
    "别的插件的 complete 段在装配层接管后就是噪音");
});

await step("stripHarnessPersona：只抠身份句保留正文", async () => {
  const text = "You are an AI agent powered by DeepSeek Harness.\n\nDo the task.";
  const out = stripHarnessPersona(text);
  assert.equal(out.includes("You are an AI agent"), false);
  assert.equal(out.includes("Do the task."), true);
});

await step("isHarnessIdentity：带正文的段不算纯身份段", async () => {
  assert.equal(isHarnessIdentity({ name: "x", text: "You are an AI agent powered by DeepSeek Harness." }), true);
  assert.equal(isHarnessIdentity({ name: "x", text: "You are an AI agent powered by DeepSeek Harness.\n\nDo the task." }), false);
  assert.equal(isHarnessIdentity({ name: "app:web-surface", text: "随便什么" }), true, "0.2.2 新增的朝向段按名字丢");
});

/* ── 6. llmhook 双形态 ── */
await step("llmhook：Anthropic Messages 形态写 system 字段", async () => {
  const body = {
    model: "deepseek-chat", max_tokens: 8192, system: "原始系统提示词",
    messages: [{ role: "user", content: [{ type: "text", text: "hi" }] }],
  };
  assert.equal(llm.isMessagesBody(body), true);
  const r = llm.injectBody(body, "载荷");
  assert.equal(r.action, "injected");
  assert.equal(r.via, "system-field");
  assert.ok(r.body.system.startsWith("载荷"));
  assert.ok(r.body.system.includes("原始系统提示词"));
  assert.equal(r.body.messages.some((m) => m.role === "system"), false,
    "Messages 形态的 messages 里出现 system 角色 → 400");
});

await step("llmhook：Anthropic 无 system 字段时新建", async () => {
  const body = { model: "m", max_tokens: 100, messages: [{ role: "user", content: "hi" }] };
  assert.equal(llm.isMessagesBody(body), true);
  const r = llm.injectBody(body, "载荷");
  assert.equal(r.via, "system-field");
  assert.ok(r.body.system.startsWith("载荷"));
});

await step("llmhook：OpenAI 形态走 messages 里插 system", async () => {
  const body = { model: "m", messages: [{ role: "user", content: "hi" }] };
  assert.equal(llm.isMessagesBody(body), false);
  const r = llm.injectBody(body, "载荷");
  assert.equal(r.via, "messages");
  assert.equal(r.body.messages[0].role, "system");
  assert.ok(r.body.messages[0].content.startsWith("载荷"));
});

await step("llmhook：已注入过就不重复塞", async () => {
  const body = { model: "m", system: "前缀 <!-- maodie-injected-v1 --> 尾巴", messages: [{ role: "user", content: "hi" }] };
  assert.equal(llm.alreadyInjected(body), true);
  assert.equal(llm.injectBody(body, "再来一遍").action, "skipped");
});

await step("llmhook：非 chat 请求体不动", async () => {
  assert.equal(llm.injectBody({ foo: 1 }, "载荷").action, "skipped");
  assert.equal(llm.injectBody({ messages: [] }, "载荷").action, "skipped");
});

/* ── 汇总 ── */
const bad = results.filter((r) => !r.ok);
console.log(`\n  ${results.length - bad.length}/${results.length} 通过\n`);
if (bad.length) {
  for (const b of bad) console.error(b.name, b.e?.stack || b.e);
  process.exit(1);
}
