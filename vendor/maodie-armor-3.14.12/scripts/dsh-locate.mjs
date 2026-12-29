#!/usr/bin/env node
// CLI 包装：真正的解析逻辑在 lib/dsh-locate.mjs
//   node scripts/dsh-locate.mjs [--json|--exe|--asar|--install|--node]
import { locate, locateNode } from "../lib/dsh-locate.mjs";

const argv = process.argv.slice(2);
const loc = locate();
loc.node = locateNode(loc);

if (argv.includes("--json")) console.log(JSON.stringify(loc, null, 2));
else if (argv.includes("--exe")) console.log(loc.exe || "");
else if (argv.includes("--asar")) console.log(loc.appAsar || "");
else if (argv.includes("--install")) console.log(loc.installDir || "");
else if (argv.includes("--node")) console.log(loc.node || "");
else {
  console.log(`安装目录：${loc.installDir || "(没找到)"}  [${loc.source}]`);
  console.log(`主程序：  ${loc.exe || "-"}`);
  console.log(`app.asar：${loc.appAsar || "-"}`);
  console.log(`node：    ${loc.node || "-"}`);
  if (!loc.installDir) {
    console.log("用 DSH_INSTALL_DIR=<安装根目录> 指一下，或确认 DeepSeek Harness 装过并启动过至少一次。");
  }
}
process.exit(loc.installDir ? 0 : 2);
