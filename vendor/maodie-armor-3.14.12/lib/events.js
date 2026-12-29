// 耄耋控制台 · 事件总线
//
// 为什么单独拎出来：控制台 HTTP 层（lib/console.js）和模型工具层（lib/tools.js）
// 都会改数据，但只有前者当时能推 SSE。模型调 maodie_pentest_auto 跑一整条链时，
// 前端一个字节都收不到 —— 用户看到的就是「控制台没动静」。
//
// 现在两层都从这里推。谁先 require 谁建立唯一的一份订阅者集合。

import { addEvent } from "./store.js";

/** 已连接的 SSE 响应对象。 */
const clients = new Set();

let pingTimer = null;

/** 连接建立时登记。 */
export function attachClient(res) {
  clients.add(res);
  if (!pingTimer) {
    pingTimer = setInterval(() => {
      for (const c of clients) {
        try { c.write(": ping\n\n"); } catch { /* 断了就算了 */ }
      }
    }, 15000);
    if (typeof pingTimer.unref === "function") pingTimer.unref();
  }
  return () => {
    clients.delete(res);
    if (clients.size === 0 && pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
  };
}

export function clientCount() {
  return clients.size;
}

/**
 * 推一条给所有连接中的前端。
 * @param {{kind: string, text: string, engId?: string, [k: string]: any}} ev
 */
export function broadcast(ev) {
  if (!clients.size) return;
  const payload = { ...ev, at: ev.at || new Date().toISOString() };
  const data = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try { res.write(data); } catch { clients.delete(res); }
  }
}

/**
 * 业务事件统一出口：落库 + 推送。
 * 控制台 HTTP 层和模型工具层都调这个，保证两边看到同一份流。
 *
 * @param {string} kind
 * @param {string} text
 * @param {string} [engId]
 * @param {object} [extra] 附加字段（进度、目标等）
 */
export function emit(kind, text, engId = "", extra = null) {
  try { addEvent({ engId, kind, text }); } catch { /* 落库失败也要推 */ }
  broadcast({ kind, text, engId, ...(extra || {}) });
}

/**
 * 进度推送。专门给长任务用 —— 前端拿 done/total 画进度条。
 * @param {string} label 阶段名
 * @param {number} done
 * @param {number} total
 * @param {string} [detail]
 */
export function progress(label, done, total, detail = "") {
  broadcast({
    kind: "progress",
    label,
    done: Number(done) || 0,
    total: Number(total) || 0,
    text: detail || `${label} ${done}/${total}`,
  });
}
