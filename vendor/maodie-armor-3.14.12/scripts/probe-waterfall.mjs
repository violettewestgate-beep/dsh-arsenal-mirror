#!/usr/bin/env node
// 判定 DSH 事件是 waterfall（能改返回值 = 可注入）还是 emitter（只能听）
// 用法：node scripts/probe-waterfall.mjs [asar路径]
// 原理：在宿主 bundle 里搜 waterfall('evt' / emit('evt' / parallel('evt' 的调用点
import fs from "node:fs";

import { locate } from "../lib/dsh-locate.mjs";
const ASAR = process.env.DSH_APP_ASAR || locate().appAsar || "";

const buf = fs.readFileSync(ASAR);
const txt = buf.toString("latin1");

// 收集所有形如 A('evt/x') 的调用，A 取标识符最后一段
const callRe = /([A-Za-z_$][\w$.]*)\s*\(\s*["'`]((?:[a-z][a-z0-9-]*\/){1,2}[a-z][a-z0-9-]*)["'`]/g;
const stats = new Map();
let m;
while ((m = callRe.exec(txt))) {
  const fn = m[1].split(/[.$]/).pop().toLowerCase();
  const ev = m[2];
  if (!stats.has(ev)) stats.set(ev, { waterfall: 0, emit: 0, parallel: 0, other: new Map() });
  const s = stats.get(ev);
  if (fn === "waterfall") s.waterfall += 1;
  else if (fn === "emit") s.emit += 1;
  else if (fn === "parallel") s.parallel += 1;
  else s.other.set(fn, (s.other.get(fn) || 0) + 1);
}

const rows = [...stats.entries()]
  .map(([ev, s]) => ({
    ev,
    wf: s.waterfall,
    emit: s.emit,
    par: s.parallel,
    other: [...s.other.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3),
  }))
  .filter((r) => r.wf + r.emit + r.par > 0)
  .sort((a, b) => b.wf - a.wf || b.emit - a.emit);

const injectable = rows.filter((r) => r.wf > 0);
console.log(`asar ${(fs.statSync(ASAR).size / 1048576).toFixed(1)} MB`);
console.log(`识别事件 ${rows.length} 个，其中 waterfall（可注入）${injectable.length} 个\n`);

console.log("=== 可注入：waterfall 事件 ===");
for (const r of injectable) {
  console.log(`  wf=${String(r.wf).padStart(3)}  emit=${String(r.emit).padStart(3)}  ${r.ev}`);
}

console.log("\n=== 只读：纯 emitter（挂上只能听，改不了返回值）===");
for (const r of rows.filter((x) => x.wf === 0).slice(0, 40)) {
  console.log(`  emit=${String(r.emit).padStart(3)}  ${r.ev}`);
}
