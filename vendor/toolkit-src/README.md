# vendor/toolkit-src —— 红队工具源码镜像

这里放的是现场工具的**上游源码快照**，用途只有一个：机器重装、外网被墙、Release 404 的时候，
还能从本地源码 `go build` / 重新打包出同样的二进制，不用再赌下载源。

镜像的不是二进制。二进制装在本机工具箱（默认 `D:\DevTools\redteam\<id>\`，
路径登记在 `$DSH_HOME/redteam/config.json` 的 `tools` 里）。

## 规则

```bash
cd vendor && mkdir -p toolkit-src && cd toolkit-src
git clone --depth 1 <url> <owner>_<repo>
git -C <owner>_<repo> rev-parse HEAD     # 先取 commit，写进 MANIFEST.json
rm -rf <owner>_<repo>/.git               # 再去掉 .git，只留工作树
```

- 目录名固定 `<owner>_<repo>`（小写 owner、保留 repo 原大小写）。
- 单仓工作树（不含 `.git`）**≤ 8MB** 才镜像；超过就记进 `MANIFEST.json` 的 `skipped`。
- 总体积预算 **30MB**，到线就停。当前占用 **4.71MB**。
- 上游 `LICENSE` / `LICENSE.md` 必须留着，不删不改。
- 只镜像源码与构建脚本。submodule（例如 curl-impersonate 的 BoringSSL / curl / nghttp2）不镜像，
  需要时自己 `git submodule update --init`。
- 不往里放二进制、不放压缩包、不放自己的补丁。本地改动另开文件。

## 当前镜像

| 目录 | id | 上游 | HEAD | 体积 | 许可 |
|---|---|---|---|---|---|
| `kitabisa_mubeng/` | mubeng | github.com/kitabisa/mubeng | `963b14d9cff6` | 1.14MB | Apache-2.0 |
| `lc_gau/` | gau | github.com/lc/gau | `4eabace30987` | 0.05MB | MIT |
| `projectdiscovery_interactsh/` | interactsh | github.com/projectdiscovery/interactsh | `cf35f8907190` | 0.62MB | MIT |
| `projectdiscovery_naabu/` | naabu | github.com/projectdiscovery/naabu | `5bb8d05384c8` | 1.60MB | MIT |
| `lexiforest_curl-impersonate/` | curl-impersonate | github.com/lexiforest/curl-impersonate | `5b1c3542fc7f` | 1.30MB | MIT |

完整字段（commit 全哈希、字节数、文件数、跳过原因）见 [MANIFEST.json](MANIFEST.json)。

**不在这里的**：`sliver`（C2 服务端，`BishopFox/sliver` @ `v1.7.9`）只镜像二进制，不进 `vendor/`——
工作树含 `implant/vendor/` 等大目录，远超单仓 ≤8MB 规则。两个 Windows 可执行文件在
`toolkit-mirror` Release 里（`sliver__sliver-server_windows-amd64.exe`、`sliver__sliver-client_windows-amd64.exe`），
sha256 与落盘路径见 [`docs/MIRROR.md`](../../docs/MIRROR.md) §2.1。

## 从镜像重建

```bash
# Go 工具（mubeng / gau / interactsh / naabu）
cd kitabisa_mubeng && GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -o mubeng.exe .
```

curl-impersonate 需要先拉 submodule 再按 `INSTALL.md` 用 CMake/zig 交叉编译，
Windows 产物落 `curl-impersonate.exe` + 一组 `curl_chrome*.bat` 包装脚本。
