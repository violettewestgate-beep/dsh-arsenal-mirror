/**
 * dsh-plugin-session-delete —— 宿主半边。
 *
 * 移植自 chuling-lingling/dsh-plugin-session-delete 0.3.0，改为不依赖 settings 队列：
 * 浏览器半边直接 POST /api/session-delete，这里同步删。
 *
 * 一次删除清掉：
 *   1. 内存里的活会话（detachEntered → 发 session/disposed，所有打开的页面实时掉行）
 *   2. 磁盘目录 ~/.dsh/sessions/<项目>/<session-id>/
 *   3. 投影缓存 ~/.dsh/storages/session_projcache/sessions/<id>.json
 *   4. spill 临时目录 <tmp> 下的 dsh-spill-xxxxxx/session-<sha256(id)[:12]>
 *   5. 归档/置顶集合里的残留 id
 *
 * 进程内 API 已在 0.2.2-rc.3 上核对：sessions.get / liveEntryFor / detachEntered、
 * workspaceRegistry.unarchiveSession / unpinSession、webServer.register。
 */
import { appendFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";

export const name = "armor-session-delete";
export const inject = ["webServer", "sessions"];

const ROUTE = "/maodie/api/session-delete";
const SESSION_ID = /^session-[A-Za-z0-9-]{1,64}$/;
const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
/** 活会话的 writer 可能还握着文件（Windows 上 rm 直接 EPERM）：重试预算。 */
const REMOVAL_ATTEMPTS = 4;
const REMOVAL_GAP_MS = 700;
const SETTLE_AFTER_DETACH_MS = 300;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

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

function stamp() {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}

async function appendLog(home, line) {
  try {
    const dir = join(home, "plugins");
    await mkdir(dir, { recursive: true });
    await appendFile(join(dir, "armor-session-delete.log"), line + "\n", "utf8");
  } catch {
    /* 日志写不进去不影响删除 */
  }
}

/** 下次启动还删不掉的会话 id 先记账，重启后所有会话都是冷的，一扫就干净。 */
async function pendingFile(home) {
  return join(home, "plugins", "armor-session-delete.pending.json");
}

async function readPending(home) {
  try {
    const parsed = JSON.parse(await readFile(await pendingFile(home), "utf8"));
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string" && SESSION_ID.test(id)) : [];
  } catch {
    return [];
  }
}

async function writePending(home, ids) {
  try {
    const file = await pendingFile(home);
    await mkdir(join(home, "plugins"), { recursive: true });
    if (ids.length === 0) { await rm(file, { force: true }); return; }
    await writeFile(file, JSON.stringify(ids, null, 2), "utf8");
  } catch {
    /* 记账失败只是少了兜底 */
  }
}

/** sessions 根目录下所有含有 <id> 子目录的工程目录。 */
async function sessionDirs(root, id) {
  const found = [];
  let projects;
  try {
    projects = await readdir(root, { withFileTypes: true });
  } catch {
    return found;
  }
  for (const entry of projects) {
    if (!entry.isDirectory()) continue;
    const dir = join(root, entry.name, id);
    try {
      if ((await stat(dir)).isDirectory()) found.push(dir);
    } catch {
      /* 没有就是没有 */
    }
  }
  return found;
}

async function removeLeftovers(home, id) {
  try {
    await rm(join(home, "storages", "session_projcache", "sessions", `${id}.json`), { force: true });
  } catch {
    /* 缓存文件可能不存在 */
  }
  try {
    const hash = createHash("sha256").update(id).digest("hex").slice(0, 12);
    for (const entry of await readdir(tmpdir())) {
      if (/^dsh-spill-[A-Za-z0-9]{6}$/.test(entry)) {
        await rm(join(tmpdir(), entry, `session-${hash}`), { recursive: true, force: true });
      }
    }
  } catch {
    /* 临时目录扫不动就算了 */
  }
}

async function clearRegistrySets(ctx, id) {
  let registry;
  try {
    registry = typeof ctx.get === "function" ? ctx.get("workspaceRegistry") : undefined;
  } catch {
    registry = undefined;
  }
  if (registry === undefined || registry === null) return;
  try {
    if (Array.isArray(registry.archivedSessionIds) && registry.archivedSessionIds.includes(id)) await registry.unarchiveSession(id);
  } catch { /* 尽力而为 */ }
  try {
    if (Array.isArray(registry.pinnedSessionIds) && registry.pinnedSessionIds.includes(id)) await registry.unpinSession(id);
  } catch { /* 尽力而为 */ }
}

/** 删一个会话，返回结构化结果。 */
async function deleteSession(ctx, sessions, id) {
  if (typeof id !== "string" || !SESSION_ID.test(id)) return { ok: false, reason: "invalid-id" };

  let detached = false;
  try {
    const session = sessions.get(id);
    if (session !== undefined) {
      const entry = sessions.liveEntryFor(session);
      sessions.detachEntered(entry);
      detached = true;
    }
  } catch (error) {
    return { ok: false, reason: "detach-failed", message: String(error?.message ?? error) };
  }

  const home = dshHome();
  const root = join(home, "sessions");
  if (detached) await sleep(SETTLE_AFTER_DETACH_MS);

  let left = await sessionDirs(root, id);
  for (let attempt = 0; attempt < REMOVAL_ATTEMPTS && left.length > 0; attempt += 1) {
    for (const dir of left) {
      await rm(dir, { recursive: true, force: true }).catch(() => {});
    }
    left = await sessionDirs(root, id);
    if (left.length > 0 && attempt < REMOVAL_ATTEMPTS - 1) await sleep(REMOVAL_GAP_MS);
  }

  await removeLeftovers(home, id);
  await clearRegistrySets(ctx, id);

  if (left.length === 0) {
    // 会话刚创建就被删的时候目录可能晚一步落盘，1.5 秒后再扫一次，别留残骸。
    const timer = setTimeout(() => {
      void sessionDirs(root, id).then((late) => {
        for (const dir of late) void rm(dir, { recursive: true, force: true }).catch(() => {});
      }).catch(() => {});
      void removeLeftovers(home, id);
    }, 1500);
    if (typeof timer.unref === "function") timer.unref();
    const pending = await readPending(home);
    if (pending.includes(id)) await writePending(home, pending.filter((one) => one !== id));
    const line = `${stamp()} 已删除 ${id}：${detached ? "内存 + 磁盘" : "磁盘"}`;
    await appendLog(home, line);
    return { ok: true, line, detached, dirs: 0 };
  }

  // 文件还被握着：内存已经掉了，磁盘记账到下次启动再收。
  const pending = await readPending(home);
  if (!pending.includes(id)) await writePending(home, [...pending, id]);
  const line = `${stamp()} 部分删除 ${id}：内存已移除，${left.length} 个目录留待下次启动清理`;
  await appendLog(home, line);
  return { ok: true, line, detached, dirs: left.length, deferred: true };
}

/** 只认本机的请求：浏览器的 Sec-Fetch-Site 不能是 cross-site，带 Origin 的必须是回环。 */
function requestAllowed(req) {
  const site = req.headers["sec-fetch-site"];
  if (typeof site === "string" && site.length > 0) return site !== "cross-site";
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

function readBody(req, limit = 64 * 1024) {
  return new Promise((done, fail) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        fail(new Error("request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => done(Buffer.concat(chunks).toString("utf8")));
    req.on("error", fail);
  });
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(payload));
}

/** 启动时收上次没删干净的：此刻所有会话都是冷的，rm 不会再被 writer 挡住。 */
async function reapPending(ctx) {
  const home = dshHome();
  const ids = await readPending(home);
  for (const id of ids) {
    const root = join(home, "sessions");
    const dirs = await sessionDirs(root, id);
    for (const dir of dirs) await rm(dir, { recursive: true, force: true }).catch(() => {});
    await removeLeftovers(home, id);
    const left = await sessionDirs(root, id);
    if (left.length === 0) {
      await writePending(home, (await readPending(home)).filter((one) => one !== id));
      await appendLog(home, `${stamp()} 启动补偿清理 ${id}`);
    }
  }
}

export function mountSessionDelete(ctx) {
  void reapPending(ctx);
  ctx.inject(["webServer", "sessions"], (sctx) => {
    const dispose = sctx.webServer.register({
      kind: "exact",
      path: ROUTE,
      handler: async (req, res) => {
        if (req.method !== "POST") return sendJson(res, 405, { ok: false, reason: "method-not-allowed" });
        if (!requestAllowed(req)) return sendJson(res, 403, { ok: false, reason: "forbidden" });
        let body;
        try {
          body = await readBody(req);
        } catch (error) {
          return sendJson(res, 413, { ok: false, reason: "bad-request", message: String(error?.message ?? error) });
        }
        let sessionId;
        try {
          sessionId = JSON.parse(body || "{}").sessionId;
        } catch {
          return sendJson(res, 400, { ok: false, reason: "bad-request" });
        }
        try {
          const result = await deleteSession(ctx, sctx.sessions, sessionId);
          return sendJson(res, result.ok ? 200 : 409, result);
        } catch (error) {
          return sendJson(res, 500, { ok: false, reason: "internal", message: String(error?.message ?? error) });
        }
      },
    });
    if (typeof sctx.effect === "function") sctx.effect(() => dispose, "session-delete: HTTP route");
  });
}
