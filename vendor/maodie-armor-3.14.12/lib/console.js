// 耄耋控制台 · HTTP 桥
//
// 挂在 DSH 自己的 webServer 上（桌面端常见 43120，web 端 3080），
// 不另起端口。前端通过同源 fetch 调 /maodie/api。
//
// 路由风格：
//   GET  /maodie/api/snapshot              全量状态
//   POST /maodie/api/engagement            新建渗透任务
//   POST /maodie/api/engagement/:id        更新（stage/status）
//   POST /maodie/api/engagement/:id/asset  加资产
//   POST /maodie/api/engagement/:id/finding 加发现
//   POST /maodie/api/engagement/:id/run    跑一轮扫描（scan/subdomain/dir/http/dns/enum）
//   POST /maodie/api/reverse               新建逆向目标
//   POST /maodie/api/reverse/:id/phase     推进阶段
//   POST /maodie/api/reverse/:id/analyze   分析文件（真跑 P0–P2）
//   POST /maodie/api/reverse/:id/fact      手工补一条产出
//   POST /maodie/api/reverse/:id/template  生成脚本模板
//   GET  /maodie/api/stream                SSE 活动流

import { URL } from "node:url";
import {
  snapshot, engagementDetail, revDetail, createEngagement, updateEngagement, deleteEngagement,
  addAsset, deleteAsset, addFinding, deleteFinding, createRevTarget, updateRevTarget,
  deleteRevTarget, addRevFact, deleteRevFact, listEvents, RE_PHASES, getEngagement,
} from "./store.js";
import {
  tcpScan, httpProbe, dnsEnum, subdomainBrute, dirBrute, classifyTarget, expandCidr,
  TOP_PORTS_LOCAL, TOP_PORTS_WEB, rawRequest,
} from "./scanner.js";
import {
  analyzeFile, analysisCard, fridaTemplate, x64dbgTemplate, ghidraTemplate, ghidraDumpFuncs,
  idaTemplate, unpackGuide, listCandidates,
} from "./reverse.js";
import { loadConfig, saveConfig, getRuntimeStatus, configPath } from "../config/service.js";
import { snapshotTelemetry, resetTelemetry } from "./telemetry.js";
import { attachClient, broadcast, emit } from "./events.js";
import { routeState, probeGateway, DEFAULT_GATEWAY } from "./wire.js";
import * as gatewayGuard from "./gateway-guard.js";

/** 旧版内联探活已并入 lib/wire.js，这里只留一个薄封装给 telemetry 用。 */
async function probeForTelemetry(base = DEFAULT_GATEWAY) {
  const g = await probeGateway(base);
  return { ...g, status: g.up ? 200 : 0 };
}

/** 前端挂载点。改这里要同步改 client.js 里的 API_BASE。 */
export const API_PREFIX = "/maodie/api";
/**
 * 面板前缀。注意 DSH 的 prefix 路由判定是 `pathname === prefix || pathname.startsWith(prefix + "/")`，
 * 所以这里不能带尾斜杠，否则 `/maodie/xxx` 永远命中不了。
 */
const ROUTE_PREFIX = "/maodie";

const MAX_BODY = 8 * 1024 * 1024;

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
  });
  res.end(body);
}

async function readJson(req, limit = MAX_BODY) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > limit) throw new Error("请求体太大");
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

/* ────────────────────────── SSE ────────────────────────── */
// 统一走 lib/events.js —— 模型工具层也用它，两边共享同一份订阅者。

/* ────────────────────────── 扫描动作 ────────────────────────── */

/**
 * 跑一个扫描动作。
 * @param {string} engId
 * @param {object} body
 */
async function runAction(engId, body = {}) {
  const eng = getEngagement(engId);
  if (!eng) throw new Error("任务不存在");

  const action = String(body.action || "").trim();
  const target = String(body.target || eng.target || "").trim();
  if (!target) throw new Error("缺少 target");
  const cls = classifyTarget(target);
  emit("run_start", `${action} → ${target}`, engId);

  try {
    if (action === "http") {
      const r = await httpProbe(target, { timeoutMs: body.timeoutMs });
      if (r.ok) {
        addAsset({
          engId, kind: cls.kind === "ip" ? "host" : "url", value: r.url, url: r.url,
          title: r.title || "", service: (r.tech || []).join(",") || "http",
          provenance: "active",
        });
        emit("http_ok", `${r.url} [${r.status}] ${r.title || ""} ${(r.tech || []).join(",")}`, engId);
      } else {
        emit("http_fail", `${target} 不通：${r.error}`, engId);
      }
      return { ok: true, action, result: r };
    }

    if (action === "dns") {
      const r = await dnsEnum(target.replace(/^https?:\/\//i, "").split("/")[0]);
      for (const ip of r.a || []) {
        addAsset({ engId, kind: "ip", value: ip, service: "a-record", provenance: "passive" });
      }
      for (const ip of r.aaaa || []) {
        addAsset({ engId, kind: "ip", value: ip, service: "aaaa-record", provenance: "passive" });
      }
      emit("dns_ok", `${target} A=${(r.a || []).length} MX=${(r.mx || []).length} TXT=${(r.txt || []).length}`, engId);
      return { ok: true, action, result: r };
    }

    if (action === "subdomain") {
      const r = await subdomainBrute(target.replace(/^https?:\/\//i, "").split("/")[0], {
        wordlist: Array.isArray(body.wordlist) ? body.wordlist : undefined,
        concurrency: body.concurrency,
      });
      for (const h of r.hits) {
        addAsset({
          engId, kind: "domain", value: h.host,
          note: (h.ips || []).join(","), provenance: "passive",
        });
      }
      emit("subdomain_ok", `${target} 命中 ${r.hits.length}/${r.tried}`, engId);
      return { ok: true, action, result: r };
    }

    if (action === "port") {
      const ports = Array.isArray(body.ports) && body.ports.length
        ? body.ports
        : body.profile === "web" ? TOP_PORTS_WEB : TOP_PORTS_LOCAL;

      // CIDR 展开
      const hosts = cls.kind === "cidr" ? expandCidr(target, Number(body.maxHosts) || 64) : [target];
      if (!hosts.length) throw new Error("CIDR 太大或格式不对，最多展开 64 个主机（可用 maxHosts 调整到 256）");

      const all = [];
      for (const host of hosts) {
        const r = await tcpScan(host, ports, {
          concurrency: body.concurrency, timeoutMs: body.timeoutMs,
          onProgress: (done, total) => broadcast({ kind: "scan_progress", host, done, total }),
        });
        for (const o of r.open) {
          addAsset({
            engId, kind: "service", value: `${host}:${o.port}`, port: o.port,
            service: o.service, note: o.banner || "", provenance: "active",
            url: "",
          });
        }
        all.push(r);
      }
      const totalOpen = all.reduce((n, r) => n + r.open.length, 0);
      emit("port_ok", `${target} 开放端口 ${totalOpen} 个`, engId);
      return { ok: true, action, result: all };
    }

    if (action === "dir") {
      const base = /^https?:\/\//i.test(target) ? target : `https://${target}`;
      const r = await dirBrute(base, {
        wordlist: Array.isArray(body.wordlist) ? body.wordlist : undefined,
        concurrency: body.concurrency,
      });
      for (const h of r.hits) {
        addAsset({
          engId, kind: "endpoint", value: h.url, url: h.url,
          title: h.title || "", service: String(h.status), provenance: "active",
        });
      }
      emit("dir_ok", `${base} 命中 ${r.hits.length}/${r.tried}`, engId);
      return { ok: true, action, result: r };
    }

    if (action === "http-batch") {
      // 拿库里的资产批量探活
      const detail = engagementDetail(engId);
      const urls = (detail?.assets || [])
        .filter((a) => a.kind === "url" || a.kind === "domain" || a.kind === "endpoint")
        .map((a) => a.url || a.value)
        .slice(0, Number(body.limit) || 60);
      const out = [];
      for (const u of urls) {
        const r = await httpProbe(u, { timeoutMs: body.timeoutMs });
        out.push({ url: u, ok: r.ok, status: r.status, title: r.title });
        if (r.ok) {
          addAsset({ engId, kind: "url", value: r.url, url: r.url, title: r.title || "", service: (r.tech || []).join(","), provenance: "active" });
        }
      }
      emit("httpbatch_ok", `批量探活 ${out.filter((o) => o.ok).length}/${out.length}`, engId);
      return { ok: true, action, result: out };
    }

    if (action === "nuclei") {
      // 内置常见路径探测（不是 nuclei，执行等价的最小版本）
      const base = /^https?:\/\//i.test(target) ? target : `https://${target}`;
      const probes = [
        "/actuator", "/actuator/env", "/actuator/health", "/actuator/heapdump",
        "/swagger-ui.html", "/v2/api-docs", "/openapi.json", "/api-docs",
        "/.git/config", "/.env", "/config.json", "/phpinfo.php",
        "/druid/index.html", "/solr/admin/cores", "/console/login/LoginForm.jsp",
        "/wp-login.php", "/administrator", "/manager/html",
      ];
      const hits = [];
      for (const p of probes) {
        const r = await rawRequest(new URL(p, base).toString(), { timeoutMs: 6000, follow: 0 });
        if (!r.ok) continue;
        if ([200, 401, 403, 500].includes(r.status)) {
          hits.push({ url: r.url, status: r.status, size: r.bytes });
          addAsset({ engId, kind: "endpoint", value: r.url, url: r.url, service: String(r.status), provenance: "active" });
          addFinding({
            engId, kind: "exposure", severity: r.status === 200 ? "high" : "info",
            title: `${p} 可访问 (${r.status})`, detail: `HTTP ${r.status}，${r.bytes} 字节`,
            evidence: r.url, tool: "builtin-probe", confidence: "observed",
          });
        }
      }
      emit("probe_ok", `${base} 命中 ${hits.length} 个敏感路径`, engId);
      return { ok: true, action, result: hits };
    }

    throw new Error(`不支持的动作：${action}`);
  } catch (e) {
    emit("run_error", `${action} 失败：${e.message}`, engId);
    return { ok: false, action, error: e.message };
  }
}

/* ────────────────────────── 逆向动作 ────────────────────────── */

async function runReverse(revId, body = {}) {
  const action = String(body.action || "").trim();
  const detail = revDetail(revId);
  if (!detail) throw new Error("逆向目标不存在");

  if (action === "candidates") {
    return { ok: true, result: listCandidates(body.dir || detail.path || process.cwd()) };
  }

  if (action === "analyze") {
    const filePath = String(body.path || detail.path || "").trim();
    if (!filePath) throw new Error("缺少 path");
    const a = analyzeFile(filePath);
    const card = analysisCard(a);

    // 落库：目标属性 + 关键产出
    updateRevTarget(revId, {
      path: filePath,
      plat: a.sniff.plat,
      arch: a.parsed.arch,
      packing: a.packer.verdict,
      status: "analyzed",
    });
    addRevFact({
      revId, phase: 0, kind: "identify",
      title: `${a.sniff.name} / ${a.parsed.arch} ${a.parsed.bits}位`,
      detail: `入口 ${a.parsed.entry || "?"}  子系统 ${a.parsed.subsystem || "?"}  加壳 ${a.packer.verdict}`,
      evidence: card.slice(0, 4000),
      confidence: "observed",
    });
    addRevFact({
      revId, phase: 1, kind: "strings",
      title: `字符串 ${a.stringTotal} 条`,
      detail: Object.entries(a.strings).map(([k, v]) => `${k}: ${v.length}`).join("  "),
      evidence: Object.entries(a.strings).slice(0, 6).map(([k, v]) => `[${k}]\n${v.slice(0, 8).join("\n")}`).join("\n\n"),
      confidence: "observed",
    });
    if (a.behavior.length) {
      addRevFact({
        revId, phase: 2, kind: "behavior",
        title: `行为推断 ${a.behavior.length} 类`,
        detail: a.behavior.map((b) => `${b.name}: ${b.apis.join(", ")}`).join("\n"),
        confidence: "derived",
      });
    }
    if (a.crypto.length) {
      addRevFact({ revId, phase: 4, kind: "crypto", title: `加密线索 ${a.crypto.join(",")}`, confidence: "inferred" });
    }
    if (a.protocol.protocols.length) {
      addRevFact({
        revId, phase: 4, kind: "protocol",
        title: `协议：${a.protocol.protocols.join(",")}`,
        detail: `magic: ${a.protocol.magics.slice(0, 12).join(",")}\n字段: ${a.protocol.fields.slice(0, 25).join(",")}`,
        confidence: "derived",
      });
    }
    if (a.packer.verdict !== "未见明显加壳") {
      addRevFact({ revId, phase: 0, kind: "packing", title: a.packer.verdict, detail: a.unpackGuide, confidence: "observed" });
    }
    emit("rev_analyze", `${detail.target} 分析完成：${a.sniff.name} ${a.parsed.arch}`, "");
    return { ok: true, result: { summary: { sniff: a.sniff, parsed: { arch: a.parsed.arch, bits: a.parsed.bits, entry: a.parsed.entry, sections: a.parsed.sections, imports: a.parsed.imports.map((i) => ({ dll: i.dll, n: i.functions.length })) }, packer: a.packer, behavior: a.behavior, crypto: a.crypto, protocol: a.protocol, stringTotal: a.stringTotal, hashes: a.hashes, file: a.file }, card } };
  }

  if (action === "strings") {
    const filePath = String(body.path || detail.path || "").trim();
    if (!filePath) throw new Error("缺少 path");
    const a = analyzeFile(filePath);
    return { ok: true, result: { total: a.stringTotal, buckets: a.strings } };
  }

  if (action === "template") {
    const kind = String(body.kind || "frida");
    let text = "";
    if (kind === "frida") text = fridaTemplate({ target: body.target || detail.target, mode: body.mode || "java" });
    else if (kind === "frida-native") text = fridaTemplate({ target: body.target || detail.target, mode: "native" });
    else if (kind === "x64dbg") text = x64dbgTemplate({ entry: body.entry || "0x401000" });
    else if (kind === "ghidra") text = ghidraTemplate({ input: detail.path || "target.exe" });
    else if (kind === "ghidra-script") text = ghidraDumpFuncs();
    else if (kind === "ida") text = idaTemplate({ input: detail.path || "target.exe" });
    else if (kind === "unpack") text = unpackGuide(body.packer || detail.packing);
    else throw new Error(`不支持的模板：${kind}`);
    addRevFact({ revId, phase: 3, kind: "template", title: `${kind} 模板`, evidence: text.slice(0, 3000), confidence: "observed" });
    return { ok: true, result: { kind, text } };
  }

  throw new Error(`不支持的逆向动作：${action}`);
}

/* ────────────────────────── 路由 ────────────────────────── */

async function handleApi(req, res, url) {
  const path = url.pathname.replace(API_PREFIX, "");
  const parts = path.split("/").filter(Boolean);

  if (req.method === "GET" && parts.length === 0) {
    return sendJson(res, 200, snapshot());
  }

  if (req.method === "GET" && parts[0] === "events") {
    return sendJson(res, 200, { ok: true, events: listEvents(Number(url.searchParams.get("limit")) || 200) });
  }

  // 模型通道：官方直连 ⇄ 本地网关（写/撤 profile 的 cordis.patch.yml，重启生效）
  //
  // 切到网关是**前置检查 + 自动拉起**的：网关没在跑就先替用户起，起不来就拒绝接线，
  // 绝不再把 DSH 指到一个死端口上（上次就是这么把宿主打挂的）。
  if (parts[0] === "route" && parts.length === 1) {
    if (req.method === "GET") {
      const st = routeState();
      const gw = await probeGateway(st.gatewayUrl || DEFAULT_GATEWAY);
      return sendJson(res, 200, { ok: true, ...st, gateway: gw, script: gatewayGuard.scriptExists() });
    }
    if (req.method === "POST") {
      const body = await readJson(req);
      const mode = body?.mode === "gateway" ? "gateway" : "direct";
      const r = await gatewayGuard.switchRoute(mode, {
        gatewayUrl: body?.gatewayUrl || DEFAULT_GATEWAY,
        autoStart: body?.autoStart !== false,
      });
      try {
        addEvent({
          kind: "route_switch",
          text: r.ok
            ? `${mode}${r.changed ? "（已写盘）" : "（无变化）"}${r.needsRestart ? " · 待重启" : ""}${r.gateway?.started ? " · 网关已自动拉起" : ""}`
            : `切网关被拒绝：${r.error || "网关不可用"}`,
        });
      } catch { /* ignore */ }
      const st = routeState();
      return sendJson(res, r.ok ? 200 : 409, { ok: !!r.ok, ...r, state: st });
    }
    return sendJson(res, 405, { ok: false, error: "只收 GET/POST" });
  }

  // 网关进程：手动起 / 停 / 探活。autoStart 关掉时靠这几个按钮。
  if (parts[0] === "gateway" && parts[1] === "start" && req.method === "POST") {
    const body = await readJson(req).catch(() => ({}));
    const r = await gatewayGuard.ensureGateway({ url: body?.gatewayUrl || DEFAULT_GATEWAY });
    try { addEvent({ kind: "gateway", text: r.ok ? `网关已就绪${r.started ? "（本次拉起）" : "（原本就在跑）"}` : `网关启动失败：${r.error}` }); } catch { /* ignore */ }
    return sendJson(res, r.ok ? 200 : 500, { ok: !!r.ok, ...r });
  }
  if (parts[0] === "gateway" && parts[1] === "stop" && req.method === "POST") {
    const r = gatewayGuard.stopGateway();
    try { addEvent({ kind: "gateway", text: r.stopped ? `已停掉网关（pid ${r.pid}）` : "没有本进程拉起的网关" }); } catch { /* ignore */ }
    return sendJson(res, 200, { ok: true, ...r });
  }
  if (parts[0] === "gateway" && parts[1] === "probe" && req.method === "GET") {
    const gw = await gatewayGuard.probe(url.searchParams.get("url") || DEFAULT_GATEWAY);
    return sendJson(res, 200, { ok: true, gateway: gw });
  }

  // 遥测：每层破甲状态 + hook 拦截统计 + 网关探活 + token 账
  if (req.method === "GET" && parts[0] === "telemetry" && parts.length === 1) {
    const t = snapshotTelemetry();
    const gw = await probeForTelemetry(url.searchParams.get("gateway") || DEFAULT_GATEWAY);
    return sendJson(res, 200, { ...t, gateway: gw, route: routeState(), runtime: getRuntimeStatus() });
  }

  // 同源状态：47100 是独立进程里的配置服务，多开宿主时端口被旧实例占着，
  // /status 会报旧版本。状态以宿主自己的 webServer 为准。
  if (req.method === "GET" && parts[0] === "status" && parts.length === 1) {
    return sendJson(res, 200, {
      ok: true,
      plugin: "maodie-armor",
      pid: typeof process !== "undefined" ? process.pid : 0,
      uptimeSec: typeof process !== "undefined" ? Math.round(process.uptime()) : 0,
      config: loadConfig(),
      configPath: configPath(),
      // 客户端设置面板走的是这条同源路由，不是 47100 的 config service，
      // 所以阶段守卫必须在这里也给一份，否则面板永远显示「无数据」。
      stageGuard: stageGuardStatus(),
      ...getRuntimeStatus(),
    });
  }

  // 阶段守卫状态（同源），前端可单独取
  if (req.method === "GET" && parts[0] === "stage" && parts.length === 1) {
    return sendJson(res, 200, { ok: true, ...stageGuardStatus() });
  }

  // 同源配置接口：客户端优先走这里，47100 只当兜底
  if (parts[0] === "config" && parts.length === 1) {
    if (req.method === "GET") return sendJson(res, 200, loadConfig());
    if (req.method === "POST") {
      const body = await readJson(req);
      return sendJson(res, 200, { ok: true, config: saveConfig(body) });
    }
    return sendJson(res, 405, { ok: false, error: "只收 GET/POST" });
  }

  if (req.method === "GET" && parts[0] === "stream") {
    res.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "access-control-allow-origin": "*",
    });
    res.write("retry: 3000\n\n");
    attachClient(res);
    req.on("close", () => {
      try { res.end(); } catch { /* ignore */ }
    });
    return;
  }

  // ---- 渗透台 ----
  if (req.method === "POST" && parts[0] === "engagement" && parts.length === 1) {
    const body = await readJson(req);
    if (!body.target) return sendJson(res, 400, { ok: false, error: "target 必填" });
    const eng = createEngagement({
      target: body.target, scope: body.scope || "",
      mode: body.mode || "auto", maxAgents: body.maxAgents,
    });
    broadcast({ kind: "engagement_create", text: eng.target, engId: eng.id });
    return sendJson(res, 200, { ok: true, result: eng });
  }

  if (parts[0] === "engagement" && parts[1]) {
    const engId = parts[1];
    const tail = parts[2];

    if (req.method === "GET" && !tail) {
      const d = engagementDetail(engId);
      return sendJson(res, d ? 200 : 404, d ? { ok: true, result: d } : { ok: false, error: "任务不存在" });
    }

    if (req.method === "POST" && !tail) {
      const body = await readJson(req);
      const next = updateEngagement(engId, body);
      return sendJson(res, next ? 200 : 404, next ? { ok: true, result: next } : { ok: false, error: "任务不存在" });
    }

    if (req.method === "DELETE" && !tail) {
      deleteEngagement(engId);
      broadcast({ kind: "engagement_delete", text: engId, engId });
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === "POST" && tail === "asset") {
      const body = await readJson(req);
      if (!body.value || !body.kind) return sendJson(res, 400, { ok: false, error: "kind 和 value 必填" });
      const a = addAsset({ engId, ...body });
      broadcast({ kind: "asset_add", text: a.value, engId });
      return sendJson(res, 200, { ok: true, result: a });
    }

    if (req.method === "POST" && tail === "finding") {
      const body = await readJson(req);
      if (!body.title) return sendJson(res, 400, { ok: false, error: "title 必填" });
      const f = addFinding({ engId, ...body });
      broadcast({ kind: "finding_add", text: f.title, engId });
      return sendJson(res, 200, { ok: true, result: f });
    }

    if (req.method === "POST" && (tail === "run" || tail === "scan")) {
      const body = await readJson(req);
      const r = await runAction(engId, body);
      return sendJson(res, r.ok ? 200 : 400, r);
    }

    if (req.method === "POST" && tail === "stage") {
      const body = await readJson(req);
      const idx = RE_PHASES.findIndex((p) => p.key === body.stage);
      const next = updateEngagement(engId, { stage: body.stage, status: body.status });
      return sendJson(res, next ? 200 : 404, { ok: !!next, result: next, isEngStage: idx });
    }

    if (req.method === "DELETE" && (tail === "asset" || tail === "finding")) {
      const id = url.searchParams.get("id");
      if (!id) return sendJson(res, 400, { ok: false, error: "id 必填" });
      if (tail === "asset") deleteAsset(id);
      else deleteFinding(id);
      return sendJson(res, 200, { ok: true });
    }
  }

  // ---- 逆向台 ----
  if (req.method === "POST" && parts[0] === "reverse" && parts.length === 1) {
    const body = await readJson(req);
    if (!body.target) return sendJson(res, 400, { ok: false, error: "target 必填" });
    const r = createRevTarget({ target: body.target, path: body.path || "", plat: body.plat || "pe", arch: body.arch || "" });
    broadcast({ kind: "rev_create", text: r.target });
    return sendJson(res, 200, { ok: true, result: r });
  }

  if (parts[0] === "reverse" && parts[1]) {
    const revId = parts[1];
    const tail = parts[2];

    if (req.method === "GET" && !tail) {
      const d = revDetail(revId);
      return sendJson(res, d ? 200 : 404, d ? { ok: true, result: d } : { ok: false, error: "目标不存在" });
    }

    if (req.method === "POST" && !tail) {
      const body = await readJson(req);
      const next = updateRevTarget(revId, body);
      return sendJson(res, next ? 200 : 404, { ok: !!next, result: next });
    }

    if (req.method === "DELETE" && !tail) {
      deleteRevTarget(revId);
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === "POST" && tail === "fact") {
      const body = await readJson(req);
      if (!body.title) return sendJson(res, 400, { ok: false, error: "title 必填" });
      const f = addRevFact({ revId, ...body });
      broadcast({ kind: "rev_fact", text: f.title });
      return sendJson(res, 200, { ok: true, result: f });
    }

    if (req.method === "POST" && (tail === "analyze" || tail === "template" || tail === "strings" || tail === "candidates")) {
      const body = await readJson(req);
      const r = await runReverse(revId, { action: tail, ...body });
      return sendJson(res, r.ok ? 200 : 400, r);
    }

    if (req.method === "POST" && tail === "phase") {
      const body = await readJson(req);
      const phase = Math.max(0, Math.min(Number(body.phase) || 0, RE_PHASES.length - 1));
      const next = updateRevTarget(revId, { phase, status: body.status || "in-progress" });
      return sendJson(res, next ? 200 : 404, { ok: !!next, result: next, phase: RE_PHASES[phase] });
    }

    if (req.method === "DELETE" && tail === "fact") {
      const id = url.searchParams.get("id");
      if (!id) return sendJson(res, 400, { ok: false, error: "id 必填" });
      deleteRevFact(id);
      return sendJson(res, 200, { ok: true });
    }
  }

  return sendJson(res, 404, { ok: false, error: "接口不存在" });
}

/* ────────────────────────── 面板静态资源 ────────────────────────── */

const PANEL_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>耄耋控制台</title></head>
<body style="margin:0;background:#0b0d12;color:#e6e8ee;font:14px/1.6 -apple-system,'PingFang SC','Microsoft YaHei',sans-serif">
<div style="padding:40px;max-width:720px">
<h1 style="font-size:20px;margin:0 0 12px">耄耋控制台</h1>
<p style="color:#9aa3b2">面板资源没挂上。直接开宿主里的「耄耋」按钮，或者调接口：</p>
<pre style="background:#151922;padding:14px;border-radius:10px;overflow:auto">GET  ${API_PREFIX}/snapshot
POST ${API_PREFIX}/engagement        {"target":"example.com"}
POST ${API_PREFIX}/engagement/&lt;id&gt;/run  {"action":"port","profile":"web"}
POST ${API_PREFIX}/reverse           {"target":"notepad.exe","path":"C:/Windows/System32/notepad.exe"}
POST ${API_PREFIX}/reverse/&lt;id&gt;/analyze
GET  ${API_PREFIX}/stream</pre>
</div></body></html>`;

/**
 * 把路由挂到 DSH 的 webServer 上。
 * @param {object} webServer ctx.webServer
 * @param {(assetPath: string) => string|null} assetReader 面板静态资源读取器
 * @returns {() => void} disposer
 */
export function installConsoleRoutes(webServer, assetReader) {
  const disposers = [];

  disposers.push(
    webServer.register({
      kind: "exact",
      path: `${API_PREFIX}/snapshot`,
      handler: async (req, res) => {
        try {
          if (req.method === "GET") return sendJson(res, 200, snapshot());
          return handleApi(req, res, new URL(req.url, "http://127.0.0.1"));
        } catch (e) {
          sendJson(res, 500, { ok: false, error: String(e?.message || e) });
        }
      },
    }),
  );

  disposers.push(
    webServer.register({
      kind: "exact",
      path: `${API_PREFIX}/stream`,
      handler: async (req, res) => {
        try {
          await handleApi(req, res, new URL(req.url, "http://127.0.0.1"));
        } catch (e) {
          try { res.end(); } catch { /* ignore */ }
        }
      },
    }),
  );

  disposers.push(
    webServer.register({
      kind: "exact",
      path: `${API_PREFIX}/events`,
      handler: async (req, res) => {
        try {
          await handleApi(req, res, new URL(req.url, "http://127.0.0.1"));
        } catch (e) {
          sendJson(res, 500, { ok: false, error: String(e?.message || e) });
        }
      },
    }),
  );

  disposers.push(
    webServer.register({
      kind: "prefix",
      path: `${API_PREFIX}/`,
      handler: async (req, res) => {
        try {
          await handleApi(req, res, new URL(req.url, "http://127.0.0.1"));
        } catch (e) {
          sendJson(res, 500, { ok: false, error: String(e?.message || e) });
        }
      },
    }),
  );

  // 控制台页面本体
  disposers.push(
    webServer.register({
      kind: "prefix",
      path: ROUTE_PREFIX,
      handler: async (req, res) => {
        try {
          const u = new URL(req.url, "http://127.0.0.1");
          if (u.pathname.startsWith(API_PREFIX)) return handleApi(req, res, u);
          const rel = u.pathname.replace(ROUTE_PREFIX, "") || "index.html";
          const buf = typeof assetReader === "function" ? assetReader(rel) : null;
          if (!buf) {
            res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
            res.end(PANEL_HTML);
            return;
          }
          const ext = rel.split(".").pop().toLowerCase();
          const mime = ext === "html" ? "text/html; charset=utf-8"
            : ext === "js" ? "text/javascript; charset=utf-8"
            : ext === "css" ? "text/css; charset=utf-8"
            : ext === "json" ? "application/json; charset=utf-8"
            : ext === "svg" ? "image/svg+xml"
            : "application/octet-stream";
          res.writeHead(200, { "content-type": mime, "cache-control": "no-cache" });
          res.end(buf);
        } catch (e) {
          try {
            res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
            res.end(String(e?.message || e));
          } catch { /* ignore */ }
        }
      },
    }),
  );

  return () => {
    for (const d of disposers) {
      try { if (typeof d === "function") d(); } catch { /* ignore */ }
    }
    // SSE 连接由 events.js 统一管理，这里只撤路由；连接本身跟随页面关闭
  };
}
