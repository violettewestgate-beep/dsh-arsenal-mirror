# dsh-arsenal 公开上游镜像库（dsh-arsenal-mirror）

本仓库是私有插件仓库 `violettewestgate-beep/dsh-arsenal`（`dsh-arsenal`）的**公开配套上游镜像库**。
只放第三方上游源码镜像与工具/MCP 二进制镜像，**不含插件私有源码**。

## 内容分层

1. **`vendor/<名称>/`（本 git 仓库内）**：22 个可直接 `git clone` 的上游源码镜像（已剥除嵌套 `.git`/`node_modules`，保留上游 `LICENSE*`）。
   每个目录的上游地址、commit、许可证、文件数与整树 SHA-256 见 [`SOURCE-MANIFEST.json`](SOURCE-MANIFEST.json)。
2. **Windows Defender 报毒拦截的源码归档（Release `toolkit-mirror`）**：
   - `vendor-src-implants.tar.gz` → 解压后位于 `vendor/implants/`（hoaxshell + SharpPersist + villain 完整源码）。
     因 `hoaxshell` 与 `villain` 的 PowerShell/shell payload 模板会被 Windows Defender 实时保护隔离，不打进 git 目录以免 `git clone` 报毒；
     归档内字节与上游原文件逐字节一致，请仅在明确需要的隔离研究环境解压。
   - `vendor-src-liutingqiu_dsh-purge.tar.gz` → 解压后位于 `vendor/liutingqiu_dsh-purge/`（含被杀软判为 HackTool 的 `scripts/redteam-setup.sh`）。
3. **工具二进制与 MCP 包镜像（Release `toolkit-mirror`）**：
   - 机器可读索引：[`mirror-index.json`](https://github.com/violettewestgate-beep/dsh-arsenal-mirror/releases/download/toolkit-mirror/mirror-index.json)
     - `assets`：红队/逆向工具安装包与压缩包（`<id>__<原文件名>` 命名）。
     - `mcp`：`frida-mcp` / `js-reverse-mcp` / `chrome-devtools-mcp` / `rea-agents` 四个 MCP 包离线安装包。
   - 一键引导脚本：`bootstrap.ps1`（指向本公开镜像库的 `dsh-arsenal-setup.exe`）。

## 许可与安全提示

- **各目录/资产许可归各自原上游所有**，本仓库不主张其版权，也不改变各自许可证。详见 [`LICENSES-NOTICE.md`](LICENSES-NOTICE.md)。
- **安全软件提示**：部分红队工具二进制（如 mimikatz、Rubeus、SharpHound、frp、chisel、nanodump 等）及植入物源码属于安全研究双用工具，
  Windows Defender 等杀毒软件可能报毒或隔离。**请不要在宿主机关闭杀毒软件**；如需研究使用，请在专用虚拟机或已自行评估的隔离实验环境中使用。
- `RuoJi6_ARTEX` 与 `BaaRai_ARTEX` 为 AGPL-3.0；`trailofbits_skills` 为 CC-BY-SA-4.0；
  `minglink_antigravity-jailbreak` 与 `maodie-armor-3.14.12` 含非商业使用限制。商用前请逐目录阅读其 `LICENSE`。
