// 回归：技能闸门只拦「动手」的工具，且只认当前这一站的 skill
// node scripts/test-skill-gate.mjs
import assert from "node:assert/strict";
import { skillNeed, skillFirstDecision, routeMessageFor, evidenceState, planFor, isLightTask } from "../lib/skill-route-inject.js";
import { missingEvidence, isElectronTask, beginTask, saveTask, STAGE_DIR } from "../lib/stage-guard.mjs";
import fsx from "node:fs";
import pathx from "node:path";

const cases = [];
function t(name, fn) { cases.push([name, fn]); }

t("未置位时全放行", () => {
  skillNeed.clear();
  for (const n of ["read", "pwsh", "maodie_exec", "write"]) {
    assert.equal(skillFirstDecision(n).kind, "allow", n);
  }
});

t("置位后动手类被拦", () => {
  skillNeed.set(["reverse-engineering"], "P1");
  for (const n of ["pwsh", "bash", "maodie_exec", "write", "edit"]) {
    const r = skillFirstDecision(n);
    assert.equal(r.kind, "deny", `${n} 应该被拦`);
    assert.ok(r.reason.includes("reverse-engineering"), `${n} 的提示要带阶段 skill 名`);
  }
});

t("置位后只读类放行（本轮修复点）", () => {
  skillNeed.set(["reverse-engineering"], "P1");
  for (const n of ["read", "grep", "glob", "read_image", "todo_write", "maodie_overview", "maodie_re_state", "ask_user_question"]) {
    assert.equal(skillFirstDecision(n).kind, "allow", `${n} 不该被拦`);
  }
  assert.equal(skillNeed.active(), true, "只读放行不能顺手解闸");
});

t("加载 skill 即解闸", () => {
  skillNeed.set(["reverse-engineering"], "P1");
  assert.equal(skillFirstDecision("skill").kind, "allow");
  assert.equal(skillNeed.active(), false, "调 skill 之后闸门要清");
  assert.equal(skillFirstDecision("pwsh").kind, "allow");
});

t("路由注入只列本阶段 skill，其余进候选池", () => {
  const r = routeMessageFor("破解 雷神加速器 卡密 授权校验", {});
  assert.ok(Array.isArray(r.gate), "要返回 gate 数组");
  assert.ok(r.gate.length <= 8, `gate 上限 8，实际 ${r.gate.length}`);
  assert.ok(r.gate.length <= r.names.length, "gate 不能超过命中总数");
  assert.ok(r.text.includes("本阶段闸门") || r.text.includes("本阶段未指定"), "注入文本要有阶段闸门行");
  assert.ok(!r.text.includes("先按顺序用 skill 工具加载"), "旧的「全量加载」文案要消失");
  // 阶段外的命中必须只出现在候选池里
  const poolLine = r.text.split("\n").find((l) => l.startsWith("候选池")) || "";
  for (const n of r.gate) {
    if (poolLine) assert.ok(!poolLine.includes(n), `${n} 同时在闸门和候选池`);
  }
});

t("Electron 目标自动切 asar 流水线", () => {
  const r = routeMessageFor("破解 Electron 应用，解包 app.asar 找登录接口", {});
  assert.equal(r.pipe, "reverse-electron", "应选 reverse-electron，实际 " + r.pipe);
  assert.ok(r.text.includes("asar-extract"), "命令要落 asar-extract");
});

t("普通 PE 目标仍走原逆向流水线", () => {
  const r = routeMessageFor("破解 __probe__.exe 的卡密校验", {});
  assert.equal(r.pipe, "reverse", "应选 reverse，实际 " + r.pipe);
  assert.ok(!r.text.includes("asar-extract"), "PE 线不该出现 asar-extract");
});

// 阶段说法：不同阶段按阶段表给不同 skill，不按打分排序，也不靠想象
t("阶段说法：P0/P2/P4 各给各的 skill", () => {
  const base = "破解 __probe__.exe 的卡密校验";
  const p0 = routeMessageFor(base, { phase: "P0" });
  const p2 = routeMessageFor(base, { phase: "P2" });
  const p4 = routeMessageFor(base, { phase: "P4" });
  assert.notDeepEqual(p0.gate, p2.gate, "P0 与 P2 的闸门不能一样");
  assert.notDeepEqual(p2.gate, p4.gate, "P2 与 P4 的闸门不能一样");
  assert.ok(p2.gate.includes("reverse-engineering") || p2.gate.includes("game-hacking"), "P2 应给动态/协议类专家，实际 " + p2.gate.join(","));
  assert.ok(p4.gate.includes("game-hacking") || p4.gate.includes("as-ctf-reverse"), "P4 应给补丁/定位类专家，实际 " + p4.gate.join(","));
});

t("闸门名来自阶段表，不来自打分排序", () => {
  const r = routeMessageFor("破解 __probe__.exe 的卡密校验", { phase: "P1" });
  // 阶段表 P1 = reverse-engineering + as-ctf-reverse；打分排序里 game-hacking 可能更高，但不该顶门
  assert.ok(r.gate.includes("as-ctf-reverse"), "P1 必须点名 as-ctf-reverse，实际 " + r.gate.join(","));
});

t("证据表跟目标形态走：native 要断点，Electron 不要求", () => {
  const nat = { taskId: "t", target: "a.exe", intent: "破解 a.exe", phase: "P2", level: "binary", receipts: [] };
  const ele = { taskId: "u", target: "app.asar", intent: "解包 app.asar 找授权", phase: "P2", level: "binary", receipts: [] };
  assert.equal(isElectronTask(ele), true);
  assert.equal(isElectronTask(nat), false);
  const a = missingEvidence(nat).join("/");
  const b = missingEvidence(ele).join("/");
  assert.notEqual(a, b, "两种形态的 P2 证据要求必须不同");
  assert.ok(a.includes("动态断点"), "native P2 仍要动态断点：" + a);
  assert.ok(!b.includes("动态断点"), "Electron P2 不该要动态断点：" + b);
  assert.ok(b.includes("接口清单"), "Electron P2 要接口清单：" + b);
});

// 阶段不是猜的：回执写到 P2，路由必须跟到 P2
t("盘上证据决定站：回执到 P2，闸门就换 P2 的 skill", () => {
  const target = "C:\\__maodie_test__\\evidence.exe";
  const task = beginTask({ target, intent: "破解 evidence.exe 的卡密校验", level: "binary" });
  const taskFile = pathx.join(STAGE_DIR, task.taskId + ".json");
  try {
    const atP0 = routeMessageFor("破解 evidence.exe 的卡密校验", { phaseTarget: target });
    saveTask({ ...task, phase: "P2", receipts: [{ phase: "P0" }, { phase: "P1" }] });
    const atP2 = routeMessageFor("破解 evidence.exe 的卡密校验", { phaseTarget: target });
    const ev = evidenceState(target);
    assert.equal(ev.phase, "P2", "以盘上 phase 为准");
    assert.notDeepEqual(atP0.gate, atP2.gate, "P0 与 P2 闸门不能一样");
    assert.ok(atP2.gate.includes("reverse-engineering"), "P2 应给 reverse-engineering，实际 " + atP2.gate.join(","));
  } finally {
    try { fsx.unlinkSync(taskFile); } catch { /* 测试收尾 */ }
  }
});

// 同站不同证据 → 换 skill，闸门跟着换
t("证据换 skill：redis 未授权和 sql 注入不该给同一套", () => {
  const mk = (target, note) => {
    const task = beginTask({ target, intent: "打 " + target, level: "binary" });
    saveTask({ ...task, phase: "P3", receipts: [{ phase: "P0" }, { phase: "P1" }, { phase: "P2", note }] });
    return task;
  };
  const a = mk("10.0.0.11", "redis 6379 未授权，config get dir 回显成功");
  const b = mk("10.0.0.12", "注入点确认：id=1 报错，sqlmap 可跑");
  try {
    const pa = planFor("10.0.0.11");
    const pb = planFor("10.0.0.12");
    assert.ok(pa.gate.join(",").includes("redis"), "redis 证据应给 redis 专家，实际 " + pa.gate.join(","));
    assert.ok(pb.gate.join(",").includes("sql"), "注入证据应给 sql 专家，实际 " + pb.gate.join(","));
    assert.notDeepEqual(pa.gate, pb.gate, "同站不同证据必须给不同 skill");
    const ra = routeMessageFor("打 10.0.0.11", { phaseTarget: "10.0.0.11" });
    assert.deepEqual(ra.gate, pa.gate.slice(0, 3), "闸门必须等于证据选出的 skill");
  } finally {
    for (const x of [a, b]) { try { fsx.unlinkSync(pathx.join(STAGE_DIR, x.taskId + ".json")); } catch { /* 收尾 */ } }
  }
});

// 问自己版本/文档/状态，不是干活，别挂闸门
t("自省查询不挂闸门：版本对比/README/生效状态", () => {
  for (const q of [
    "相比与3.9.1版本 3.14.9更新了多少东西",
    "README 里技能表在哪",
    "部署了吗 生效了吗",
    "资源怎么调用的",
  ]) {
    assert.equal(isLightTask(q), true, "应判轻量：" + q);
    const r = routeMessageFor(q, {});
    assert.equal(r.light, true, "应走轻量档：" + q);
    assert.deepEqual(r.gate, [], "不应挂闸门：" + q);
    assert.ok(!/硬提醒|必做/.test(r.text), "不该催加载 skill：" + q);
  }
});

let pass = 0;
for (const [name, fn] of cases) {
  try { fn(); console.log("  PASS " + name); pass += 1; }
  catch (e) { console.log("  FAIL " + name + " :: " + e.message); }
}
console.log(`${pass}/${cases.length} pass`);
process.exit(pass === cases.length ? 0 : 1);
