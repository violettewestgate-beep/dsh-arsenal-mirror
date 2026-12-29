// 观测总线：把「哪层注了、注了多少、命中缓存没」攒起来，给设置面板看。
//
// 为什么单独一个模块：写数据的在 index.js（层字符数）和 lib/llmhook.js（拦截统计），
// 读数据的在 lib/console.js（HTTP 路由）。直接互相 import 会成环，
// 这里做单向的寄存点，谁写谁读都不互相依赖。

const state = {
  layers: [],
  hook: { seen: 0, injected: 0, skipped: 0, via: {}, lastAt: "" },
  requests: [],          // 最近 N 次出站请求的摘要
  startedAt: new Date().toISOString(),
};

const MAX_REQUESTS = 40;

/** 层清单：装配时写一次，带字符数与估算 token。 */
export function setLayers(layers) {
  state.layers = Array.isArray(layers)
    ? layers.map((l) => ({
      name: String(l.name || ""),
      order: Number(l.order) || 0,
      role: l.role || "",
      chars: Number(l.chars) || 0,
      sections: Number(l.sections) || 0,
      enabled: l.enabled !== false,
    }))
    : [];
}

/** hook 每次拦截都推一条。 */
export function pushHook(info = {}) {
  const h = state.hook;
  h.seen += 1;
  if (info.action === "injected") h.injected += 1;
  else h.skipped += 1;
  const via = String(info.via || "?");
  h.via[via] = (h.via[via] || 0) + 1;
  h.lastAt = new Date().toISOString();

  state.requests.unshift({
    at: h.lastAt,
    via,
    action: info.action || "?",
    host: info.host || "",
    model: info.model || "",
    bytes: Number(info.bytes) || 0,
    msgs: Number(info.msgs) || 0,
  });
  if (state.requests.length > MAX_REQUESTS) state.requests.length = MAX_REQUESTS;
}

/** 一次请求的 token 账：字符 → 估算 token，顺便算缓存友好的前缀长度。 */
export function tokenBudget({ chars, tokens, cachedChars } = {}) {
  const c = Number(chars) || 0;
  const t = Number(tokens) || Math.round(c / 1.5);          // 中文约 1.5 字/token
  const cc = Number(cachedChars) || 0;
  const saved = cc > 0 ? Math.round(cc / 1.5) : 0;
  return {
    chars: c,
    estTokens: t,
    cachedChars: cc,
    savedTokens: saved,
    savedPct: t > 0 ? Math.round((saved / t) * 100) : 0,
  };
}

export function snapshotTelemetry() {
  const layers = state.layers;
  const staticChars = layers.filter((l) => l.enabled).reduce((n, l) => n + l.chars, 0);
  const byRole = {};
  for (const l of layers) {
    const k = l.role || "misc";
    byRole[k] = (byRole[k] || 0) + l.chars;
  }
  return {
    ok: true,
    startedAt: state.startedAt,
    layers,
    static: tokenBudget({ chars: staticChars }),
    byRole,
    hook: { ...state.hook, via: { ...state.hook.via } },
    requests: state.requests.slice(0, 20),
  };
}

export function resetTelemetry() {
  state.hook = { seen: 0, injected: 0, skipped: 0, via: {}, lastAt: "" };
  state.requests = [];
  return true;
}
