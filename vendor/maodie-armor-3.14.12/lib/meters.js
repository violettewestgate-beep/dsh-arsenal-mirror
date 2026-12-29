/**
 * dsh-plugin-maodie-meters —— 宿主半边。
 *
 * 两路数据，一条 HTTP 路由 /api/maodie-meters/snapshot：
 *   1. token 用量：扫 ~/.dsh/storages/session_projcache/sessions/*.json 里
 *      record.rows.tokenUsage.val.totals（DSH 自己逐轮累加的，跨会话全历史）。
 *   2. 账户余额：GET https://api.deepseek.com/user/balance，Bearer 取
 *      process.env.DEEPSEEK_API_KEY 或 ~/.dsh/.credentials.yaml 的 refs.DEEPSEEK_API_KEY。
 *
 * 余额结果缓存 60s，用量缓存 3s —— 状态条 20s 轮询打不穿官方接口。
 */
import { readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

export const name = "armor-meters";
export const inject = ["webServer"];

const ROUTE = "/maodie/api/meters";
const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
const DEFAULT_BALANCE_URL = "https://api.deepseek.com/user/balance";
/** 元 / 百万 token；config.json 可覆盖。 */
const DEFAULT_PRICING = {
  label: "deepseek-chat 公开价",
  currency: "CNY",
  cacheHit: 0.5,
  cacheMiss: 2,
  output: 8,
};
const BALANCE_TTL_MS = 60_000;
const USAGE_TTL_MS = 3_000;
const BALANCE_TIMEOUT_MS = 8_000;
const TOP_N = 8;

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

function dshHome() {
  const env = process.env.DSH_HOME;
  if (typeof env === "string" && env.trim().length > 0) {
    const v = env.trim();
    if (v === "~") return resolve(homedir());
    if (v.startsWith("~/") || v.startsWith("~\\")) return resolve(join(homedir(), v.slice(2)));
    return resolve(v);
  }
  return resolve(join(homedir(), ".dsh"));
}

/** 插件目录下的 config.json：{ balanceUrl?, pricing?: {cacheHit,cacheMiss,output,label} } */
async function loadConfig() {
  const file = join(dshHome(), "maodie-meters.json");
  try {
    const parsed = JSON.parse(await readFile(file, "utf8"));
    const pricing = { ...DEFAULT_PRICING, ...(parsed?.pricing ?? {}) };
    return {
      balanceUrl: typeof parsed?.balanceUrl === "string" && parsed.balanceUrl ? parsed.balanceUrl : DEFAULT_BALANCE_URL,
      pricing: {
        label: String(pricing.label ?? DEFAULT_PRICING.label),
        currency: String(pricing.currency ?? DEFAULT_PRICING.currency),
        cacheHit: num(pricing.cacheHit),
        cacheMiss: num(pricing.cacheMiss),
        output: num(pricing.output),
      },
    };
  } catch {
    return { balanceUrl: DEFAULT_BALANCE_URL, pricing: { ...DEFAULT_PRICING } };
  }
}

async function apiKey() {
  const env = process.env.DEEPSEEK_API_KEY;
  if (typeof env === "string" && env.trim().length > 0) return env.trim();
  try {
    const text = await readFile(join(dshHome(), ".credentials.yaml"), "utf8");
    const m = /^[ \t]*DEEPSEEK_API_KEY:[ \t]*["']?([^\s"']+)["']?[ \t]*$/m.exec(text);
    if (m) return m[1];
  } catch {
    /* 没有凭据文件就走空 key 分支 */
  }
  return null;
}

function costOf(totals, pricing) {
  return (
    (totals.input * pricing.cacheMiss +
      totals.cacheRead * pricing.cacheHit +
      totals.output * pricing.output) /
    1_000_000
  );
}

/* ── token 用量 ── */

async function scanUsage() {
  const dir = join(dshHome(), "storages", "session_projcache", "sessions");
  let names;
  try {
    names = (await readdir(dir)).filter((n) => n.endsWith(".json"));
  } catch {
    return { sessions: 0, totals: { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 }, rows: [] };
  }

  const totals = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };
  const rows = [];
  for (const file of names) {
    let doc;
    try {
      doc = JSON.parse(await readFile(join(dir, file), "utf8"));
    } catch {
      continue;
    }
    const val = doc?.record?.rows?.tokenUsage?.val;
    const t = val?.totals;
    if (!t) continue;
    const row = {
      id: String(doc?.record?.identity?.sessionId ?? file.replace(/\.json$/, "")),
      createdAt: num(doc?.record?.identity?.createdAt),
      input: num(t.uncachedInputTokens),
      cacheRead: num(t.cacheReadTokens),
      cacheWrite: num(t.cacheWriteTokens),
      output: num(t.outputTokens),
    };
    rows.push(row);
    totals.input += row.input;
    totals.cacheRead += row.cacheRead;
    totals.cacheWrite += row.cacheWrite;
    totals.output += row.output;
  }
  rows.sort((a, b) => b.input + b.cacheRead + b.output - (a.input + a.cacheRead + a.output));
  return { sessions: rows.length, totals, rows };
}

let usageCache = { at: 0, value: null };

async function usage(fresh) {
  const now = Date.now();
  if (!fresh && usageCache.value && now - usageCache.at < USAGE_TTL_MS) return usageCache.value;
  const scanned = await scanUsage();
  const config = await loadConfig();
  const tokens = scanned.totals.input + scanned.totals.cacheRead + scanned.totals.output;
  const value = {
    at: now,
    sessions: scanned.sessions,
    totals: { ...scanned.totals, tokens },
    cost: {
      value: Number(costOf(scanned.totals, config.pricing).toFixed(4)),
      currency: config.pricing.currency,
      label: config.pricing.label,
      pricing: config.pricing,
    },
    top: scanned.rows.slice(0, TOP_N).map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      tokens: r.input + r.cacheRead + r.output,
      input: r.input,
      cacheRead: r.cacheRead,
      output: r.output,
    })),
  };
  usageCache = { at: now, value };
  return value;
}

/* ── 账户余额 ── */

let balanceCache = { at: 0, value: null };

async function balance(fresh) {
  const now = Date.now();
  if (!fresh && balanceCache.value && now - balanceCache.at < BALANCE_TTL_MS) return balanceCache.value;

  const key = await apiKey();
  if (!key) {
    const value = { ok: false, reason: "no-api-key", at: now };
    balanceCache = { at: now, value };
    return value;
  }

  const config = await loadConfig();
  try {
    const res = await fetch(config.balanceUrl, {
      method: "GET",
      headers: { authorization: `Bearer ${key}`, accept: "application/json" },
      signal: AbortSignal.timeout(BALANCE_TIMEOUT_MS),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status} ${text.slice(0, 120)}`);
    const data = JSON.parse(text);
    const info = Array.isArray(data?.balance_infos) ? data.balance_infos[0] : null;
    const value = {
      ok: true,
      at: now,
      available: data?.is_available === true,
      currency: String(info?.currency ?? "CNY"),
      total: num(info?.total_balance),
      granted: num(info?.granted_balance),
      toppedUp: num(info?.topped_up_balance),
    };
    balanceCache = { at: now, value };
    return value;
  } catch (error) {
    const value = { ok: false, reason: String(error?.message ?? error).slice(0, 200), at: now };
    balanceCache = { at: now, value };
    return value;
  }
}

/* ── HTTP ── */

function requestAllowed(req) {
  const site = req.headers["sec-fetch-site"];
  if (typeof site === "string" && site.length > 0 && site !== "none") return site !== "cross-site";
  const origin = req.headers.origin;
  if (typeof origin === "string" && origin.length > 0) {
    try {
      return LOOPBACK.has(new URL(origin).hostname);
    } catch {
      return false;
    }
  }
  return true;
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(payload));
}

export function mountMeters(ctx) {
  ctx.inject(["webServer"], (sctx) => {
    const dispose = sctx.webServer.register({
      kind: "exact",
      path: ROUTE,
      handler: async (req, res) => {
        if (req.method !== "GET") return sendJson(res, 405, { ok: false, reason: "method-not-allowed" });
        if (!requestAllowed(req)) return sendJson(res, 403, { ok: false, reason: "forbidden" });
        let fresh = false;
        try {
          fresh = new URL(req.url ?? "/", "http://127.0.0.1").searchParams.get("fresh") === "1";
        } catch {
          fresh = false;
        }
        try {
          const [u, b] = await Promise.all([usage(fresh), balance(fresh)]);
          return sendJson(res, 200, { ok: true, usage: u, balance: b });
        } catch (error) {
          return sendJson(res, 500, { ok: false, reason: String(error?.message ?? error) });
        }
      },
    });
    if (typeof sctx.effect === "function") sctx.effect(() => dispose, "maodie-meters: HTTP route");
  });
}
