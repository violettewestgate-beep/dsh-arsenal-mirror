// 通道切换：官方直连 ⇄ 本地网关
//
// 这条链路的开关不在插件代码里，在 profile 的 cordis.patch.yml：
//   deepseek-account 路由靠 inferenceOrigin 决定打哪儿
// 所以「切换」= 写/撤那一个补丁块。宿主读它是启动时的事 —— 切换后必须重启 DSH。
//
// 这个模块同时给两拨人用：
//   scripts/gateway-wire.mjs（命令行）
//   lib/console.js（设置面板按钮 → POST /maodie/api/route）
// 保证两条路写出来的东西字节一致，不会一个能用一个不能用。

import fs from "node:fs";
import path from "node:path";
import os from "node:os";

export const MARK = "# [maodie-gw]";
export const DEFAULT_GATEWAY = "http://127.0.0.1:8788";

/** provider → 该改谁。deepseek-official 的 settingsNs 是 llm-deepseek，不写插件 config。 */
export const OWNER = {
  "deepseek-account": { kind: "plugin", id: "deepseek-account", key: "inferenceOrigin" },
  "deepseek-official": { kind: "settings", ns: "llm-deepseek", key: "baseURL" },
};

export function dshHome() {
  return process.env.DSH_HOME || path.join(process.env.USERPROFILE || os.homedir(), ".dsh");
}

export function findProfiles(home = dshHome()) {
  const dir = path.join(home, "profiles");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => path.join(dir, e.name))
    .filter((p) => fs.existsSync(path.join(p, "cordis.patch.yml")));
}

/** 从 patch 文本认当前 provider（最后一个 agent-default-model 块说的算）。 */
export function detectProvider(yamlText) {
  const blocks = String(yamlText || "").split(/^- id:/m).slice(1);
  let found = null;
  for (const b of blocks) {
    if (!/^\s*agent-default-model/.test(b)) continue;
    const m = /\n\s+provider:\s*"?([\w.-]+)"?/.exec(b);
    if (m) found = m[1];
  }
  return found;
}

/** 把标记块整段剪掉。 */
export function stripBlock(yamlText) {
  const lines = String(yamlText || "").split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith(MARK)) {
      i += 1;
      while (i < lines.length && /^\s*#/.test(lines[i])) i += 1;
      if (i < lines.length && /^- id:/.test(lines[i])) {
        i += 1;
        while (i < lines.length && !/^- /.test(lines[i])) i += 1;
        i -= 1;
      }
      continue;
    }
    out.push(lines[i]);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

/**
 * 把同一个 `- id:` 的重复块收成一个。
 *
 * 为什么必须有这一步：`stripBlock` 只认 `# [maodie-gw]` 标记，历史上留下的、
 * **不带标记**的 llm-deepseek 块它看不见，于是每切一次网关就多叠一份 ——
 * 实测叠到过 5 份（1 直连 + 4 网关），DSH 按后写覆盖先写，行为全看顺序。
 *
 * 保留**最后一个**：这与 DSH loader「后写覆盖先写」的语义一致，
 * 不会因为去重改变当前生效值。
 *
 * @param {string} yamlText
 * @param {string[]} ids 需要去重的顶层 id（默认只碰我们自己管的两个）
 * @returns {string}
 */
export function collapseDuplicateBlocks(yamlText, ids = ["llm-deepseek", "deepseek-account"]) {
  const want = new Set(ids);
  const lines = String(yamlText || "").split(/\r?\n/);

  /*
   * 按「组」切分：每组以一个顶格 `- ` 开头，一直到下一个顶格 `- ` 之前。
   *
   * 关键：紧贴在新块前面的注释（尤其 `# [maodie-gw]`）属于**新块**，不是上一块。
   * 如果按「见到 - 就结算上一组」的写法，标记注释会被留在上一组的 body 里，
   * 新块变成无标记 —— mountedIds() 认不出，实测 matched=false。
   * 所以结算上一组时，要把它 body 末尾的注释/空行剥出来，接到新组头上。
   */
  const groups = [];
  let cur = null;
  const fileHead = [];

  const trailSplit = (body) => {
    const att = [];
    while (body.length > 1) {
      const last = body[body.length - 1];
      if (/^\s*#/.test(last) || last.trim() === "") att.unshift(body.pop());
      else break;
    }
    return att;
  };

  for (const line of lines) {
    if (/^- /.test(line)) {
      if (cur) {
        const att = trailSplit(cur.body);
        groups.push(cur);
        cur = { att, body: [line] };
      } else {
        // 第一条块：把 fileHead 末尾的注释/空行也接过来
        const att = [];
        while (fileHead.length > 0) {
          const last = fileHead[fileHead.length - 1];
          if (/^\s*#/.test(last) || last.trim() === "") att.unshift(fileHead.pop());
          else break;
        }
        cur = { att, body: [line] };
      }
    } else if (cur) {
      cur.body.push(line);
    } else {
      fileHead.push(line);
    }
  }
  if (cur) groups.push(cur);

  const idOf = (g) => {
    const line = g.body.find((l) => /^- id:/.test(l)) || "";
    const m = /^- id:\s*["']?([\w.@/-]+)["']?/.exec(line);
    return m ? m[1] : null;
  };

  const lastIndex = new Map();
  groups.forEach((g, i) => {
    const id = idOf(g);
    if (id && want.has(id)) lastIndex.set(id, i);
  });

  const kept = groups.filter((g, i) => {
    const id = idOf(g);
    if (!id || !want.has(id)) return true;
    return lastIndex.get(id) === i;
  });

  const flat = [];
  for (const g of kept) flat.push(...g.att, ...g.body);
  return [...fileHead, ...flat]
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trimEnd() + "\n";
}

/** 数某个顶层 id 出现了几次（体检/自检用）。 */
export function countId(yamlText, id) {
  const re = new RegExp(`^- id:\\s*["']?${escRe(id)}["']?\\s*$`, "gm");
  return (String(yamlText || "").match(re) || []).length;
}

/** 所有挂载行 id（可能不止一块 —— 两个 provider 各写一份才不会被切换 provider 打空）。 */
export function mountedIds(yamlText) {
  const ids = new Set();
  const re = new RegExp(escRe(MARK) + "[\\s\\S]{0,400}?- id: ([\\w.-]+)", "g");
  let m;
  const src = String(yamlText || "");
  while ((m = re.exec(src)) !== null) ids.add(m[1]);
  return [...ids];
}

export function blockFor(owner, url) {
  const head = [
    MARK + " 推理链路改走本地网关",
    "# 网关：node gateway/maodie-gateway.mjs → " + url,
    "# 切回官方：设置面板「模型通道」→ 直连官方，或 node scripts/gateway-wire.mjs --off",
  ];
  if (owner.kind === "plugin") {
    return [...head, "- id: " + owner.id, "  config:", "    inferenceOrigin: " + url, "    allowLoopbackHttp: true", ""].join("\n");
  }
  // settings 路由（deepseek-official / llm-deepseek）：baseURL 必须以 /anthropic 结尾。
  // DSH 打的是 ${baseURL}/v1/messages，而 DeepSeek 的 anthropic 兼容口在 /anthropic 下；
  // 写成 /v1 会让请求落到 /v1/v1/messages，直接 404。
  return [...head, "- id: " + owner.ns, "  config:", "    baseURL: " + url + "/anthropic", ""].join("\n");
}

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * 读当前通道状态。
 * @param {{home?: string, gatewayUrl?: string}} [opts]
 * @returns {{mode: "direct"|"gateway", wired: boolean, provider: string|null, owner: string|null, gatewayUrl: string, profile: string|null, needsRestart: boolean }}
 */
/**
 * 从 profile 文本里取网关地址 —— **只认 [maodie-gw] 块里的**。
 *
 * 老实现是整个文件跑一条 `/inferenceOrigin|baseURL/` 正则。问题是 profile 里
 * 一直有一条 `- id: llm-deepseek / baseURL: https://api.deepseek.com/anthropic`
 * （直连官方用的），而它在文件里往往排在网关块之前 —— 于是 gatewayUrl 被解析成
 * 官方地址，前端拿它去探活 `https://api.deepseek.com/anthropic/health`，
 * 永远失败，界面显示「网关没起」，用户就去点启动，点了也还是一样。
 *
 * @param {string} text profile 全文
 * @param {string} fallback 没接网关时的默认值
 * @returns {string}
 */
export function gatewayUrlFrom(text, fallback = DEFAULT_GATEWAY) {
  const src = String(text || "");
  if (!src.includes(MARK)) return fallback;
  // MARK 之后到下一个顶格 `- ` 之间就是我们的块
  for (const chunk of src.split(MARK).slice(1)) {
    const cut = chunk.search(/\n- /);
    const body = cut >= 0 ? chunk.slice(0, cut) : chunk;
    const m = /(?:inferenceOrigin|baseURL):\s*["']?(\S+?)["']?\s*$/m.exec(body);
    if (m) return m[1];
  }
  return fallback;
}

export function routeState(opts = {}) {
  const home = opts.home || dshHome();
  const gatewayUrl = opts.gatewayUrl || DEFAULT_GATEWAY;
  const profiles = findProfiles(home);
  for (const dir of profiles) {
    const file = path.join(dir, "cordis.patch.yml");
    let text = "";
    try { text = fs.readFileSync(file, "utf8"); } catch { continue; }
    const provider = detectProvider(text);
    const wired = text.includes(MARK);
    const mountedList = mountedIds(text);
    const mounted = mountedList[0] || null;
    const owner = provider && OWNER[provider];
    const expected = owner ? (owner.kind === "plugin" ? owner.id : owner.ns) : null;
    // 没接网关 → 用默认网关地址（探活它没意义，前端会显示"没起"；接了才是真地址）
    const url = wired ? gatewayUrlFrom(text, gatewayUrl) : gatewayUrl;
    return {
      mode: wired ? "gateway" : "direct",
      wired,
      provider,
      expected,
      mounted,
      mountedList,
      // owner 保留旧字段名，前端和脚本都在读它；语义 = 实际挂载的第一行
      owner: mounted,
      // 两块一起写（account + llm-deepseek），当前 provider 对应的那行在，就算接对了
      matched: !!(wired && expected && mountedList.includes(expected)),
      gatewayUrl: url,
      profile: path.basename(dir),
      needsRestart: false,
    };
  }
  return {
    mode: "direct", wired: false, provider: null, expected: null, mounted: null,
    owner: null, matched: false, gatewayUrl, profile: null, needsRestart: false,
  };
}

/**
 * 切换通道。mode="gateway" 写补丁，mode="direct" 撤补丁。
 * @param {"gateway"|"direct"} mode
 * @param {{home?: string, gatewayUrl?: string, dryRun?: boolean}} [opts]
 * @returns {{ok: boolean, changed: boolean, mode: string, provider?: string, owner?: string, backup?: string, error?: string, needsRestart: boolean}}
 */
export function setRoute(mode, opts = {}) {
  const home = opts.home || dshHome();
  const gatewayUrl = opts.gatewayUrl || DEFAULT_GATEWAY;
  const want = mode === "gateway" ? "gateway" : "direct";
  const profiles = findProfiles(home);
  if (!profiles.length) return { ok: false, changed: false, mode: want, error: "没找到 profile", needsRestart: false };

  // 只动有 agent-default-model 的那个 profile（headless 之类没 provider 的不碰）
  const target = profiles.map((dir) => {
    const file = path.join(dir, "cordis.patch.yml");
    let text = "";
    try { text = fs.readFileSync(file, "utf8"); } catch { text = ""; }
    return { dir, file, text, provider: detectProvider(text) };
  }).find((p) => p.provider);

  if (!target) return { ok: false, changed: false, mode: want, error: "profile 里没有 agent-default-model.provider", needsRestart: false };

  const owner = OWNER[target.provider];
  if (!owner) {
    return { ok: false, changed: false, mode: want, provider: target.provider, error: `provider ${target.provider} 不在白名单`, needsRestart: false };
  }

  const ownId = owner.kind === "plugin" ? owner.id : owner.ns;
  const already = target.text.includes(MARK);

  if (want === "direct") {
    /*
     * 撤网关块 → 去重 → 再确认基线还在。
     *
     * 第三步行必须做：切到网关时，去重保留的是「最后一份」（网关那份）llm-deepseek，
     * 原来的官方 baseURL 块被吃掉了。切回直连、网关块一撤，llm-deepseek 就整个消失，
     * DSH 找不到 baseURL → 直连也废了。所以这里必须把官方基线补回来。
     */
    let cleaned = collapseDuplicateBlocks(stripBlock(target.text));
    const OFFICIAL_BASE = "https://api.deepseek.com/anthropic";
    if (!/^- id: llm-deepseek$/m.test(cleaned)) {
      cleaned = cleaned.trimEnd() + `\n\n# [direct-official] 推理直连 DeepSeek 官方 Messages 端点\n- id: llm-deepseek\n  config:\n    baseURL: ${OFFICIAL_BASE}\n`;
    } else if (!cleaned.includes(OFFICIAL_BASE)) {
      // 块还在但指着网关（异常状态）→ 改回官方
      cleaned = cleaned.replace(
        /(- id: llm-deepseek\r?\n  config:\r?\n    baseURL: )[^\r\n]*/,
        `$1${OFFICIAL_BASE}`,
      );
    }
    if (!already && cleaned === target.text) return { ok: true, changed: false, mode: "direct", provider: target.provider, owner: ownId, needsRestart: false };
    if (!opts.dryRun) {
      const bak = `${target.file}.bak-gw-${Date.now()}`;
      fs.copyFileSync(target.file, bak);
      fs.writeFileSync(target.file, cleaned, "utf8");
      return { ok: true, changed: true, mode: "direct", provider: target.provider, owner: ownId, backup: bak, needsRestart: true };
    }
    return { ok: true, changed: false, mode: "direct", provider: target.provider, owner: ownId, needsRestart: true, dryRun: true };
  }

  /*
   * 两个 provider 一起写。
   * 理由：provider 会在会话里被切换（deepseek-account ⇄ deepseek-official），
   * 只写当前那一个，切一次就打空一次 —— 用户看到「已接线」，实际一个请求都没过网关。
   * 两条路由各自读自己的键，同时指着网关，谁在前台都通。
   */
  const blocks = [...new Set(Object.values(OWNER).map((o) => (o.kind === "plugin" ? o.id : o.ns)))]
    .map((id) => {
      const o = Object.values(OWNER).find((x) => (x.kind === "plugin" ? x.id : x.ns) === id);
      return blockFor(o, gatewayUrl);
    })
    .join("\n");

  /*
   * 顺序很关键：先撤旧块 → 追加当前网关块 → **最后**去重。
   *
   * 之前把去重放在追加之前，结果是「原有那份直连 llm-deepseek + 新追加的网关
   * llm-deepseek」= 2 份，切一次攒一份。去重必须在追加之后，让新块顶掉旧块
   * （保留最后一份，与 DSH 后写覆盖先写一致）。
   */
  const next = collapseDuplicateBlocks(stripBlock(target.text).trimEnd() + "\n\n" + blocks);
  if (next === target.text) return { ok: true, changed: false, mode: "gateway", provider: target.provider, owner: ownId, needsRestart: false };
  if (!opts.dryRun) {
    const bak = `${target.file}.bak-gw-${Date.now()}`;
    fs.copyFileSync(target.file, bak);
    fs.writeFileSync(target.file, next, "utf8");
    return { ok: true, changed: true, mode: "gateway", provider: target.provider, owner: ownId, backup: bak, needsRestart: true };
  }
  return { ok: true, changed: false, mode: "gateway", provider: target.provider, owner: ownId, needsRestart: true, dryRun: true };
}

/** 网关探活（设置面板要显示"在线/没起"）。 */
export async function probeGateway(url = DEFAULT_GATEWAY, timeoutMs = 900) {
  const ctrl = new AbortController();
  let timer;
  try {
    // unref：探活是"顺手看一眼"，不该拖着进程不退。
    // （之前探完就 process.exit 会让 libuv 在 Windows 上撞 UV_HANDLE_CLOSING 断言。）
    timer = setTimeout(() => ctrl.abort(), timeoutMs);
    if (typeof timer.unref === "function") timer.unref();
    const r = await fetch(new URL("/health", url).toString(), {
      signal: ctrl.signal,
      // 显式关掉连接复用，别留 keep-alive socket 在事件循环里
      headers: { connection: "close" },
    });
    const j = await r.json().catch(() => ({}));
    return {
      up: r.status === 200,
      url,
      layers: j?.injection?.layers ?? null,
      chars: j?.injection?.chars ?? null,
      hash: j?.injection?.hash ?? null,
      retry: j?.retry ?? null,
    };
  } catch {
    return { up: false, url };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
