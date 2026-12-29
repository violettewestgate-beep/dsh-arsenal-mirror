#!/usr/bin/env node
// 假宿主：拿 node:http 模拟 DSH 的 webServer.register 接口，
// 把控制台路由挂上去跑一遍真实 HTTP 请求。
//
//   node scripts/fake-host.mjs
//   然后另开一个终端 curl http://127.0.0.1:45999/maodie/api/snapshot

import http from "node:http";
import { installConsoleRoutes } from "../lib/console.js";
import { readFileSync, existsSync } from "node:fs";
import { join, normalize, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const CONSOLE_DIR = join(HERE, "..", "console");
const PORT = Number(process.env.FAKE_PORT || 45999);

/** 复刻 dsh-host-webserver 的最小实现：exact 表 + prefix 表 + longest-prefix-wins。 */
const exact = new Map();
const prefixes = new Map();

const webServer = {
  register(route) {
    const table = route.kind === "exact" ? exact : prefixes;
    if (table.has(route.path)) throw new Error(`duplicate ${route.kind} route "${route.path}"`);
    table.set(route.path, route);
    return () => table.delete(route.path);
  },
  match(pathname) {
    const e = exact.get(pathname);
    if (e !== undefined) return e;
    let best;
    for (const [prefix, route] of prefixes) {
      if (pathname !== prefix && !pathname.startsWith(prefix + "/")) continue;
      if (best === undefined || prefix.length > best.path.length) best = route;
    }
    return best;
  },
};

function readConsoleAsset(rel) {
  const target = normalize(join(CONSOLE_DIR, rel));
  if (!target.startsWith(CONSOLE_DIR)) return null;
  if (!existsSync(target)) return null;
  try { return readFileSync(target); } catch { return null; }
}

const dispose = installConsoleRoutes(webServer, readConsoleAsset);

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, "http://127.0.0.1").pathname;
  const route = webServer.match(pathname);
  if (!route) {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found: " + pathname);
    return;
  }
  Promise.resolve(route.handler(req, res)).catch((e) => {
    try {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: String(e?.message || e) }));
    } catch { /* ignore */ }
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`假宿主跑起来了：http://127.0.0.1:${PORT}`);
  console.log(`  控制台面板：http://127.0.0.1:${PORT}/maodie`);
  console.log(`  接口：     http://127.0.0.1:${PORT}/maodie/api/snapshot`);
  console.log(`  已挂路由： exact=[${[...exact.keys()].join(", ")}]  prefix=[${[...prefixes.keys()].join(", ")}]`);
});

process.on("SIGINT", () => {
  dispose();
  server.close(() => process.exit(0));
});
