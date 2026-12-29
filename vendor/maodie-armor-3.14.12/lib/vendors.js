// 插件全景：把 DSH 里实际装了什么，一次性扫清楚。
//
// 三条数据源，合并成一张表：
//   1. profiles/*/package.json 的 dependencies —— 谁在生效
//   2. ~/.dsh/plugins/* 目录 —— 本地 file: 插件的实体
//   3. profile/node_modules/<name> —— 实际落盘的东西、版本、体积
//
// 用途：控制台「插件」面板、maodie 工具查询、integrity 体检、部署前冲突检查。

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** 本插件内置的能力（不需要单独装，跟着 armor 走）。 */
export const INTERNAL = [
  { id: "maodie-armor", label: "破甲主体", detail: "六层注入 / 17 工具 / 控制台", builtin: true },
  { id: "armor-meters", label: "表计", detail: "token 用量 + 账户余额（并入 /maodie/api/meters）", builtin: true },
  { id: "armor-session-delete", label: "会话删除", detail: "内存 + 磁盘 + 缓存 + spill 四路清理", builtin: true },
  { id: "vendors", label: "插件管理", detail: "插件清单 / 安装 / 卸载（/maodie/api/vendors）", builtin: true },
];

export function dshHome() {
  const env = process.env.DSH_HOME;
  if (typeof env === "string" && env.trim()) {
    const v = env.trim();
    if (v === "~") return os.homedir();
    if (v.startsWith("~/") || v.startsWith("~\\")) return path.join(os.homedir(), v.slice(2));
    return v;
  }
  return path.join(os.homedir(), ".dsh");
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function dirSizeKB(dir, budgetBytes = 200 * 1024 * 1024) {
  let total = 0;
  let seen = 0;
  const walk = (p, depth) => {
    if (depth > 6 || seen > 4000 || total > budgetBytes) return;
    let entries;
    try {
      entries = fs.readdirSync(p, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(p, e.name);
      seen += 1;
      try {
        if (e.isDirectory()) walk(full, depth + 1);
        else if (e.isFile()) total += fs.statSync(full).size;
      } catch {
        /* 权限 / 竞态，跳过 */
      }
    }
  };
  walk(dir, 0);
  return Math.round((total / 1024) * 10) / 10;
}

function sourceKind(spec, name) {
  if (!spec) return "unknown";
  if (spec.startsWith("file:")) return "local";
  if (spec.startsWith("git+") || spec.includes("github.com")) return "git";
  if (spec === "*" || /^\d/.test(spec)) return "npm";
  return name.startsWith("@") ? "npm" : "unknown";
}

/**
 * 全量快照。
 * @param {{home?: string}} [opts]
 */
export function vendorSnapshot(opts = {}) {
  const home = opts.home || dshHome();
  const profilesRoot = path.join(home, "profiles");
  const pluginsRoot = path.join(home, "plugins");

  const profiles = [];
  let names = [];
  try {
    names = fs
      .readdirSync(profilesRoot, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name);
  } catch {
    names = [];
  }

  /** name -> { specs:Set, profiles:Set, moduleDir } */
  const rows = new Map();
  const touch = (name) => {
    if (!rows.has(name)) rows.set(name, { name, specs: new Set(), profiles: new Set(), moduleDir: null });
    return rows.get(name);
  };

  for (const p of names) {
    const dir = path.join(profilesRoot, p);
    const pkg = readJson(path.join(dir, "package.json"));
    const deps = { ...(pkg?.dependencies || {}), ...(pkg?.devDependencies || {}) };
    profiles.push({ name: p, deps: Object.keys(deps) });
    for (const [name, spec] of Object.entries(deps)) {
      const row = touch(name);
      row.specs.add(String(spec));
      row.profiles.add(p);
      const modDir = path.join(dir, "node_modules", ...name.split("/"));
      if (!row.moduleDir && fs.existsSync(modDir)) row.moduleDir = modDir;
    }
  }

  // 本地 plugins/* 里存在但没挂进任何 profile 的，也算「装了没启用」
  try {
    for (const e of fs.readdirSync(pluginsRoot, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const dir = path.join(pluginsRoot, e.name);
      const pkg = readJson(path.join(dir, "package.json"));
      if (!pkg?.name) continue;
      const row = touch(pkg.name);
      if (!row.moduleDir) row.moduleDir = dir;
      row.localDir = dir;
    }
  } catch {
    /* 没有 plugins 目录就是干净机器 */
  }

  const plugins = [...rows.values()].map((row) => {
    const pkg = row.moduleDir ? readJson(path.join(row.moduleDir, "package.json")) : null;
    const spec = [...row.specs][0] || "";
    return {
      name: row.name,
      version: pkg?.version || null,
      title: pkg?.dsh?.name || pkg?.name || row.name,
      description: String(pkg?.description || "").slice(0, 200),
      spec,
      source: sourceKind(spec, row.name),
      profiles: [...row.profiles],
      active: row.profiles.size > 0,
      // profile 里的 node_modules 实体在 -> 宿主能 resolve 到
      resolvable: !!(row.moduleDir && fs.existsSync(path.join(row.moduleDir, "package.json"))),
      dir: row.moduleDir,
      localDir: row.localDir || null,
      sizeKB: row.moduleDir ? dirSizeKB(row.moduleDir) : 0,
      builtin: INTERNAL.some((one) => one.id === row.name),
    };
  });

  plugins.sort((a, b) => Number(b.builtin) - Number(a.builtin) || Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));

  return {
    ok: true,
    home,
    profiles,
    internal: INTERNAL,
    plugins,
    counts: {
      total: plugins.length,
      active: plugins.filter((p) => p.active).length,
      builtin: plugins.filter((p) => p.builtin).length,
      thirdParty: plugins.filter((p) => !p.builtin).length,
      totalKB: Math.round(plugins.reduce((n, p) => n + (p.sizeKB || 0), 0)),
    },
    at: Date.now(),
  };
}

/** 只留精简字段，给工具 / SSE 用。 */
export function vendorBrief(opts = {}) {
  const s = vendorSnapshot(opts);
  return {
    counts: s.counts,
    plugins: s.plugins.map((p) => ({
      name: p.name,
      version: p.version,
      source: p.source,
      active: p.active,
      resolvable: p.resolvable,
      builtin: p.builtin,
      sizeKB: p.sizeKB,
      profiles: p.profiles,
    })),
  };
}
