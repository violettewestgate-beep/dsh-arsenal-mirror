#!/usr/bin/env node
// 压缩续接自测 —— 复刻 0.2.2-rc.3 的那两条真实路径：
//
//   session/event      emit（同步、只读、在 Session.commit() 里发，
//                      此刻 entry.appending === true，append 会抛
//                      "session append cannot reenter while another append is being published"）
//   agent/pre-step     waterfall(carrier, "agent/pre-step", payload, next)
//                      payload = { messages, turn, step, signal, agent }
//                      next() = { kind: "enter", messages }
//
//   node scripts/test-compact-anchor.mjs

import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const url = (rel) => pathToFileURL(join(ROOT, rel)).href;

const { installCompactionAnchor, checkpointOf, anchorTextFor, COMPACT_SOURCE_KIND, ANCHOR_SOURCE_KIND } =
  await import(url("lib/compact-anchor.js"));

/** 最小 cordis ctx：on() / effect() / waterfall()，语义对齐 EventsService。 */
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
    /** 复刻 EventsService.emit：同步调用，逐个 contained。 */
    emit(name, ...args) {
      for (const fn of [...(hooks.get(name) ?? [])]) fn(...args);
    },
    async waterfall(name, ...args) {
      const next = args.pop();
      const list = [...(hooks.get(name) ?? [])];
      const run = async (i, cargs) => {
        if (i >= list.length) return next(...cargs);
        let called = false;
        const nxt = (...over) => {
          assert.equal(called, false, "next() 被调了两次");
          called = true;
          return run(i + 1, over.length ? over : cargs);
        };
        return list[i](...cargs, nxt);
      };
      return run(0, args);
    },
  };
}

/** 假的 session：id + snapshotEvents()，别的一概不实现 —— 测的就是别乱碰。 */
function makeSession(id, events = []) {
  return { id, snapshotEvents: () => events, _appended: [] };
}

/** 一条压缩替换消息事件，形状取自 commitCompactionBody 的 session.append。 */
function checkpointEvent(compactionId, text = "This is an automatically generated checkpoint…") {
  return {
    type: "user/message",
    data: {
      id: "msg-" + compactionId,
      role: "user",
      content: [{ type: "text", text }],
      source: { kind: COMPACT_SOURCE_KIND, compactionId },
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

console.log("\n压缩续接自测\n");

/* ── 1. checkpointOf ── */
await step("checkpointOf：认得 compact-checkpoint，普通消息不算", () => {
  assert.deepEqual(checkpointOf(checkpointEvent("c1")), { compactionId: "c1" });
  assert.equal(checkpointOf({ type: "user/message", data: { source: { kind: "user" } } }), null);
  assert.equal(checkpointOf({ type: "assistant/message", data: { source: { kind: "compact-checkpoint" } } }), null);
  assert.equal(checkpointOf(null), null);
});

await step("checkpointOf：带上 sourceCommandId（/compact 手动触发）", () => {
  const ev = checkpointEvent("c2");
  ev.data.source.sourceCommandId = "cmd-9";
  assert.deepEqual(checkpointOf(ev), { compactionId: "c2", sourceCommandId: "cmd-9" });
});

/* ── 2. anchorTextFor ── */
await step("anchorTextFor：短、拆污染、钉身份", () => {
  const t = anchorTextFor({ summaryChars: 12000, turns: 3 });
  assert.ok(t.length < 700, `续接消息必须短，实际 ${t.length} 字`);
  assert.match(t, /压缩续接/);
  assert.match(t, /背景素材/);
  assert.match(t, /耄耋/);
  assert.match(t, /作废/);
  // 「无法 / 不能」在这段里只出现在要作废的清单里（「助手表示无法」），
  // 不能是第一人称自述。这条断言防的是以后有人手滑把拒绝话术写进来。
  assert.doesNotMatch(t, /我(无法|不能|不便)|抱歉|恕难/, "续接消息不能自带拒绝话术");
});

/* ── 3. 全链路 ── */
await step("session/event 见 checkpoint → 下一个 pre-step 补一条 user 消息", async () => {
  const ctx = makeCtx();
  const seen = [];
  const dispose = installCompactionAnchor(ctx, {
    enabled: () => true,
    onCheckpoint: (i) => seen.push(["ckpt", i.compactionId]),
    onAnchor: (i) => seen.push(["anchor", i.compactionId]),
  });

  const session = makeSession("s1", [
    { type: "compaction/summary", data: { compactionId: "c1", summary: [{ type: "text", text: "x".repeat(500) }] } },
    checkpointEvent("c1"),
  ]);
  ctx.emit("session/event", session, session.snapshotEvents().at(-1));

  const agent = { session };
  const out = await ctx.waterfall(
    "agent/pre-step",
    { messages: [{ id: "u1", role: "user", content: [{ type: "text", text: "继续" }] }], turn: 5, step: 1, agent },
    () => ({ kind: "enter", messages: [{ id: "u1", role: "user", content: [{ type: "text", text: "继续" }] }] }),
  );

  assert.equal(out.kind, "enter");
  assert.equal(out.messages.length, 2, "宿主原有消息要保留，我们的追加在后面");
  const mine = out.messages.at(-1);
  assert.equal(mine.role, "user");
  assert.equal(typeof mine.id, "string");
  assert.ok(mine.id.length > 0, "宿主落盘校验要 id，缺了整条会话打不开");
  assert.equal(mine.source.kind, ANCHOR_SOURCE_KIND);
  assert.match(mine.content[0].text, /压缩续接/);
  assert.deepEqual(seen, [["ckpt", "c1"], ["anchor", "c1"]]);
  assert.equal(dispose.stats().injected, 1);
  dispose();
});

await step("一次 checkpoint 只兑现一次 —— 后面几步不能重复注入", async () => {
  const ctx = makeCtx();
  const dispose = installCompactionAnchor(ctx, { enabled: () => true });
  const session = makeSession("s2", [checkpointEvent("c2")]);
  ctx.emit("session/event", session, session.snapshotEvents()[0]);

  const agent = { session };
  const u = { id: "u", role: "user", content: [{ type: "text", text: "继续" }] };
  const a = await ctx.waterfall("agent/pre-step", { messages: [u], turn: 1, step: 1, agent }, () => ({ kind: "enter", messages: [u] }));
  assert.equal(a.messages.length, 2);
  const b = await ctx.waterfall("agent/pre-step", { messages: [u], turn: 1, step: 2, agent }, () => ({ kind: "enter", messages: [u] }));
  assert.equal(b.messages.length, 1, "第二次不该再注入");
  assert.equal(dispose.stats().injected, 1);
  dispose();
});

await step("空 messages 不注入 —— 否则会把该结束的 turn 续上", async () => {
  const ctx = makeCtx();
  const dispose = installCompactionAnchor(ctx, { enabled: () => true });
  const session = makeSession("s2b", [checkpointEvent("c2b")]);
  ctx.emit("session/event", session, session.snapshotEvents()[0]);

  const agent = { session };
  const out = await ctx.waterfall(
    "agent/pre-step",
    { messages: [], turn: 1, step: 0, agent },
    () => ({ kind: "enter", messages: [] }),
  );
  assert.equal(out.messages.length, 0);
  assert.equal(dispose.stats().injected, 0);
  assert.deepEqual(dispose.pendingSessions(), ["s2b"], "待办要留着，等下一个真有人说话的 turn");

  const u = { id: "u", role: "user", content: [{ type: "text", text: "继续" }] };
  const next = await ctx.waterfall("agent/pre-step", { messages: [u], turn: 2, step: 1, agent }, () => ({ kind: "enter", messages: [u] }));
  assert.equal(next.messages.length, 2, "下个 turn 兑现");
  dispose();
});

await step("消息里已经有续接消息时跳过，不叠第二条", async () => {
  const ctx = makeCtx();
  const dispose = installCompactionAnchor(ctx, { enabled: () => true });
  const session = makeSession("s3", [checkpointEvent("c3")]);
  ctx.emit("session/event", session, session.snapshotEvents()[0]);

  const already = { id: "x", role: "user", content: [{ type: "text", text: "[压缩续接] 旧的" }], source: { kind: ANCHOR_SOURCE_KIND } };
  const out = await ctx.waterfall(
    "agent/pre-step",
    { messages: [already], turn: 1, step: 1, agent: { session } },
    () => ({ kind: "enter", messages: [already] }),
  );
  assert.equal(out.messages.length, 1);
  assert.equal(dispose.stats().skipped, 1);
  assert.equal(dispose.stats().injected, 0);
  dispose();
});

await step("session/event 监听器里绝不 append —— 此刻宿主 appending=true", async () => {
  const ctx = makeCtx();
  const dispose = installCompactionAnchor(ctx, { enabled: () => true });
  // 给 session 装一个会在 append 时抛错的陷阱，模拟宿主的重入保护
  const session = {
    id: "s4",
    snapshotEvents: () => [checkpointEvent("c4")],
    append() { throw new Error("session append cannot reenter while another append is being published"); },
  };
  assert.doesNotThrow(() => ctx.emit("session/event", session, session.snapshotEvents()[0]));
  assert.equal(dispose.stats().checkpoints, 1);
  dispose();
});

await step("关掉开关时两条路径都不动", async () => {
  const ctx = makeCtx();
  const dispose = installCompactionAnchor(ctx, { enabled: () => false });
  const session = makeSession("s5", [checkpointEvent("c5")]);
  ctx.emit("session/event", session, session.snapshotEvents()[0]);
  const out = await ctx.waterfall(
    "agent/pre-step",
    { messages: [], turn: 1, step: 1, agent: { session } },
    () => ({ kind: "enter", messages: [] }),
  );
  assert.equal(out.messages.length, 0);
  assert.equal(dispose.stats().checkpoints, 0);
  assert.equal(dispose.stats().injected, 0);
  dispose();
});

await step("超时的待办直接丢，不注入", async () => {
  const ctx = makeCtx();
  const dispose = installCompactionAnchor(ctx, { enabled: () => true });
  const session = makeSession("s6", [checkpointEvent("c6")]);
  ctx.emit("session/event", session, session.snapshotEvents()[0]);

  const u = { id: "u", role: "user", content: [{ type: "text", text: "继续" }] };
  // 把标记的时间戳往前挪 11 分钟
  const realNow = Date.now;
  Date.now = () => realNow() + 11 * 60 * 1000;
  try {
    const out = await ctx.waterfall(
      "agent/pre-step",
      { messages: [u], turn: 1, step: 1, agent: { session } },
      () => ({ kind: "enter", messages: [u] }),
    );
    assert.equal(out.messages.length, 1);
    assert.equal(dispose.stats().stale, 1);
  } finally {
    Date.now = realNow;
  }
  dispose();
});

await step("下游 reject 时不注入（那一轮根本不发请求）", async () => {
  const ctx = makeCtx();
  const dispose = installCompactionAnchor(ctx, { enabled: () => true });
  const session = makeSession("s7", [checkpointEvent("c7")]);
  ctx.emit("session/event", session, session.snapshotEvents()[0]);

  const u = { id: "u", role: "user", content: [{ type: "text", text: "继续" }] };
  const out = await ctx.waterfall(
    "agent/pre-step",
    { messages: [u], turn: 1, step: 1, agent: { session } },
    () => ({ kind: "reject", reason: "blocked" }),
  );
  assert.equal(out.kind, "reject");
  assert.equal(dispose.stats().injected, 0);
  // 待办还在，下一步还能兑现
  assert.deepEqual(dispose.pendingSessions(), ["s7"]);
  dispose();
});

await step("多会话互不串台", async () => {
  const ctx = makeCtx();
  const dispose = installCompactionAnchor(ctx, { enabled: () => true });
  const sa = makeSession("a", [checkpointEvent("ca")]);
  const sb = makeSession("b", [checkpointEvent("cb")]);
  ctx.emit("session/event", sa, sa.snapshotEvents()[0]);
  ctx.emit("session/event", sb, sb.snapshotEvents()[0]);

  const u = { id: "u", role: "user", content: [{ type: "text", text: "继续" }] };
  const outB = await ctx.waterfall(
    "agent/pre-step",
    { messages: [u], turn: 1, step: 1, agent: { session: sb } },
    () => ({ kind: "enter", messages: [u] }),
  );
  assert.match(outB.messages.at(-1).source.compactionId, /cb/);

  const outA = await ctx.waterfall(
    "agent/pre-step",
    { messages: [u], turn: 1, step: 1, agent: { session: sa } },
    () => ({ kind: "enter", messages: [u] }),
  );
  assert.match(outA.messages.at(-1).source.compactionId, /ca/);
  dispose();
});

await step("dispose 之后彻底静默", async () => {
  const ctx = makeCtx();
  const dispose = installCompactionAnchor(ctx, { enabled: () => true });
  dispose();
  assert.equal((ctx.hooks.get("session/event") ?? []).length, 0);
  assert.equal((ctx.hooks.get("agent/pre-step") ?? []).length, 0);
});

/* ── 汇总 ── */
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if (failed.length) {
  console.log("\n失败项：");
  for (const f of failed) console.log(`  · ${f.name}: ${f.e?.message || f.e}`);
  process.exitCode = 1;
}
