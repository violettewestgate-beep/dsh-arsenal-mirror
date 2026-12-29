// 第三方插件装卸：一条命令把插件挂进/摘出所有 profile。
//
//   node scripts/vendor-install.mjs --list
//   node scripts/vendor-install.mjs --add dsh-plugin-wallpaper-engine
//   node scripts/vendor-install.mjs --add ./some-local-plugin --name dsh-plugin-x
//   node scripts/vendor-install.mjs --remove dsh-plugin-session-delete
//   node scripts/vendor-install.mjs --list --json
//
// 装的时候两条路：
//   1 本地已有实体（~/.dsh/plugins/<x> 或 source 目录）→ 直接 Node 原生 junction 挂进 profile/node_modules
//   2 没有实体 → 在 profile 目录跑 npm install（联网时）
// 摘的时候反过来：从 dependencies 删掉，再删 node_modules 里的实体/junction。

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ARG = process.argv.slice(2);
const has = (f) => ARG.includes(f);
const val = (f) => {
  const i = ARG.indexOf(f);
  return i >= 0 ? ARG[i + 1] : undefined;
};
const JSON_OUT = has("--json");
const HOME = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");

const say = (s = "") => { if (!JSON_OUT) console.log(s); };
const ok = (s) => say(`  [OK] ${s}`);
const warn = (s) => say(`  [!] ${s}`);
const bad = (s) => say(`  [X] ${s}`);

function profiles() {
  const root = path.join(HOME, "profiles");
  try {
    return fs
      .readdirSync(root, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => path.join(root, e.name))
      .filter((dir) => fs.existsSync(path.join(dir, "package.json")));
  } catch {
    return [];
  }
}

function readPkg(dir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
  } catch {
    return null;
  }
}

function writePkg(dir, pkg) {
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify(pkg, null, 2) + "\n", "utf8");
}

/** 找本地实体：~/.dsh/plugins/<name>、profile/node_modules/<name>、或用户给的路径。 */
function locateEntity(name, explicit) {
  if (explicit) {
    const dir = path.resolve(explicit);
    if (fs.existsSync(path.join(dir, "package.json"))) return dir;
  }
  const candidates = [
    path.join(HOME, "plugins", name),
    path.join(HOME, "plugins", name.replace(/^dsh-plugin-/, "")),
  ];
  for (const p of profiles()) {
    candidates.push(path.join(p, "node_modules", ...name.split("/")));
  }
  for (const dir of candidates) {
    try {
      if (fs.existsSync(path.join(dir, "package.json"))) return dir;
    } catch {
      /* ignore */
    }
  }
  return null;
}

/** junction 优先，失败重试，再失败实体拷贝 —— 和 deploy 同一套降级。 */
function linkInto(profileDir, name, srcDir) {
  const nmDir = path.join(profileDir, "node_modules");
  const link = path.join(nmDir, ...name.split("/"));
  const ready = () => fs.existsSync(path.join(link, "package.json"));

  try {
    if (ready()) {
      const real = fs.realpathSync(link);
      if (real.toLowerCase() === fs.realpathSync(srcDir).toLowerCase()) return "exists";
    }
  } catch {
    /* 不是链接就当没有 */
  }

  fs.mkdirSync(path.dirname(link), { recursive: true });
  try { fs.rmSync(link, { recursive: true, force: true }); } catch { /* ignore */ }

  try {
    fs.symlinkSync(srcDir, link, "junction");
    if (ready()) return "linked";
  } catch { /* 落到拷贝 */ }

  try {
    fs.cpSync(srcDir, link, { recursive: true });
    if (ready()) return "copied";
  } catch (e) {
    return "failed:" + (e?.code || e?.message || "unknown");
  }
  return "failed";
}

function npmInstall(profileDir, spec) {
  try {
    const out = execFileSync("npm", ["install", spec, "--no-audit", "--no-fund", "--loglevel=error"], {
      cwd: profileDir,
      encoding: "utf8",
      timeout: 10 * 60 * 1000,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      shell: process.platform === "win32",
    });
    return { ok: true, out: String(out).trim().slice(-400) };
  } catch (e) {
    return { ok: false, error: String(e?.stderr || e?.message || e).slice(-400) };
  }
}

async function mainList() {
  const mod = await import(new URL("../lib/vendors.js", import.meta.url));
  const snap = mod.vendorSnapshot({ home: HOME });
  if (JSON_OUT) {
    console.log(JSON.stringify(snap, null, 2));
    return snap;
  }
  say(`DSH_HOME ${snap.home}`);
  say(`profile  ${snap.profiles.map((p) => p.name).join(", ") || "（无）"}`);
  say("");
  say(`共 ${snap.counts.total} 个：内置 ${snap.counts.builtin} / 第三方 ${snap.counts.thirdParty}，总体积 ${(snap.counts.totalKB / 1024).toFixed(1)} MB`);
  say("");
  for (const p of snap.plugins) {
    const tag = p.builtin ? "内置" : "三方";
    const state = p.active ? (p.resolvable ? "生效" : "已挂但缺实体") : "未挂载";
    say(`  [${tag}] ${p.name}${p.version ? "@" + p.version : ""}  ${state}  ${p.sizeKB} KB  ${p.source}`);
    if (p.dir) say(`         ${p.dir}`);
  }
  return snap;
}

function add() {
  const target = val("--add") || val("--name");
  const explicit = val("--from");
  const asName = val("--name") || target;
  if (!target) {
    bad("用法：--add <包名或路径> [--name 包名] [--from 本地目录]");
    process.exitCode = 1;
    return;
  }
  const name = target.startsWith(".") || target.startsWith("/") || /^[A-Za-z]:/.test(target)
    ? asName
    : target;

  const entity = locateEntity(name, explicit || (target !== name ? target : undefined));
  const dirs = profiles();
  if (!dirs.length) {
    bad("没有 profile，先启动一次 DSH");
    process.exitCode = 1;
    return;
  }

  for (const dir of dirs) {
    const pkg = readPkg(dir);
    if (!pkg) { warn(`${path.basename(dir)}: package.json 读不出来，跳过`); continue; }
    pkg.dependencies = pkg.dependencies || {};

    let spec;
    let state;
    if (entity) {
      spec = "file:" + path.relative(dir, entity).replace(/\\/g, "/");
      state = linkInto(dir, name, entity);
    } else {
      spec = target;
      const r = npmInstall(dir, target);
      state = r.ok ? "npm" : "failed:" + r.error;
    }

    if (String(state).startsWith("failed")) {
      bad(`${path.basename(dir)}: ${name} 装不上（${state}）`);
      continue;
    }

    pkg.dependencies[name] = spec;
    writePkg(dir, pkg);
    ok(`${path.basename(dir)}: ${name} → ${spec}（${state}）`);
  }
  say("\n重启 DSH 生效。");
}

function remove() {
  const name = val("--remove");
  if (!name) {
    bad("用法：--remove <包名>");
    process.exitCode = 1;
    return;
  }
  for (const dir of profiles()) {
    const pkg = readPkg(dir);
    if (!pkg?.dependencies?.[name]) {
      warn(`${path.basename(dir)}: 没有 ${name}，跳过`);
    } else {
      delete pkg.dependencies[name];
      writePkg(dir, pkg);
      ok(`${path.basename(dir)}: 已从 dependencies 摘掉 ${name}`);
    }
    const link = path.join(dir, "node_modules", ...name.split("/"));
    if (fs.existsSync(link)) {
      try { fs.rmSync(link, { recursive: true, force: true }); ok(`${path.basename(dir)}: 已删 ${link}`); }
      catch (e) { bad(`${path.basename(dir)}: 删不掉 ${link}（${e?.code || e?.message}）`); }
    }
  }
  say("\n重启 DSH 生效。");
}

say("Maodie Armor · 插件装卸\n");
if (has("--list") || ARG.length === 0) await mainList();
else if (val("--add")) add();
else if (val("--remove")) remove();
else {
  say("用法：");
  say("  --list                                 列全部插件");
  say("  --add <包名|路径> [--name 包名]        挂进所有 profile");
  say("  --remove <包名>                        从所有 profile 摘掉");
  say("  --json                                 机器可读");
}
