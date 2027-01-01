# 许可与署名说明（LICENSES-NOTICE）

本仓库为第三方上游源码与二进制的镜像合集，**各子目录/资产适用其自身许可证，互不覆盖**（本仓库不整体套用单一 MIT 许可）。

## 需要特别注意非商业 / 同方式共享 / Copyleft 条款的目录

| 目录 / 归档 | 许可证 | 关键约束（摘要，具体以目录内 LICENSE 原文为准） |
|---|---|---|
| `vendor/minglink_antigravity-jailbreak/`（已更新至 `v4.0.7` `da8ab373`）与 Release `Minglink__Antigravity-jailbreak__da8ab37313d8.tar.gz` | 上游自定义非商业许可（版权所有 (c) 2026 无限N代 · 反重力） | 禁止商业使用与收费分发；仅允许**非商业原样**无偿转发，必须附带许可证全文与原作者署名；**不允许修改后再分发**（融合时须自有措辞重写机制并注明参考来源与限制） |
| `vendor/maodie-armor-3.14.12/` | CC BY-NC-SA 4.0 + 上游附加条款 | 非商业使用；演绎作品须以相同方式共享并保留署名 |
| `vendor/trailofbits_skills/` | CC BY-SA 4.0（Trail of Bits） | 保留署名与许可全文；改编的 Markdown/文档依 CC BY-SA 4.0 同许可提供（附 NOTICE.md） |
| `vendor/BaaRai_ARTEX/`、`vendor/RuoJi6_ARTEX/` | AGPL-3.0 | 强 Copyleft；网络服务提供与再分发须按 AGPL-3.0 提供对应源代码 |
| Release `vendor-src-implants.tar.gz` 内 `villain/` | CC BY-NC-ND 4.0 | **禁商用、禁止演绎（ND）**；必须原样分发并保留 `villain/LICENSE.md` |
| Release `vendor-src-implants.tar.gz` 内 `hoaxshell/`、`SharpPersist/` | BSD-2-Clause / Apache-2.0 | 保留各自 LICENSE 与版权声明 |
| `vendor/SigmaHQ_sigma/` | DRL 1.1（规则） | 允许复制分发；须保留规则作者署名、规则集 URI 及 DRL 1.1 许可正文/链接（已附 `LICENSE.Detection.Rules.md`） |

## 其余主要目录许可证

- MIT：`zhaoxuya520_reverse-skill`、`kalil0321_reverse-api-engineer`、`minglink_dsh-workflows`、`minglink_dsh-jailbreak-workflow`、`mrexodia_ida-pro-mcp`、`e2sy_jailbreak-archives`、`kerberosclaw_llm_jailbreak_test_kit`、`ljagiello_ctf-skills`、`GreyDGL_PentestGPT`、`ninipa_oh-my-dsh-slim`、`angel291592_dsh-submodel` 等（各目录内附 LICENSE 原文与版权人）。
- Apache-2.0：`ghidra-mcp`、`mukul975_Anthropic-Cybersecurity-Skills`、`morenlendan_dsh-moren-unlimited`、`liutingqiu_dsh-purge`（Release 归档）等。
- `toolkit-src/`：内含 mubeng / gau / interactsh / naabu / curl-impersonate 五个源码快照，各自许可详见 `vendor/toolkit-src/MANIFEST.json` 与各子目录 `LICENSE`。

工具二进制（`mirror-index.json` 的 `assets` 与 `mcp`）版权归各自上游项目所有，按上游各自许可证分发。


---

## 2026-12-31 Release toolkit-mirror 新增源码归档（25 项）

本批源码归档统一上传至公开库 `violettewestgate-beep/dsh-arsenal-mirror` 的 Release `toolkit-mirror`（`.tar.gz` 隔离分发，避免 `git clone` 触发 Windows Defender 隔离并控制 git 仓体积），并在 `SOURCE-MANIFEST.json` 的 `release_archives` 下逐项登记 `asset` / `bytes` / `sha256` / `files` / `commit_full` / `path_after_extract`。

各归档顶层均为单一目录 `path_after_extract`（同仓库多版本归档使用带 tag/短 sha 后缀的独立顶层目录，解压到同一父目录互不覆盖）。**源码内容上游原样保留（仅去掉 `.git` 目录）**：含 payload / webshell / 内存马 / PoC 的归档仅作离线隔离研究样本，严禁在未授权环境或宿主机直接运行其安装、构建与攻击脚本。各归档适用其自身许可证，互不覆盖。

| 归档资产 | 上游仓库与 pin commit | 许可证 | 说明 |
|---|---|---|---|
| `songquanpeng__one-api__8df4a2670b98.tar.gz` | `songquanpeng/one-api` @ `8df4a2670b98266bd287c698243fff327d9748cf` | MIT（`LICENSE`） | 上游原样源码归档（已剔除 `.git` 元数据，保留 LICENSE 与 README），隔离使用勿在工作机直接跑安装脚本；解压后顶层目录 `songquanpeng__one-api__8df4a2670b98` |
| `redcanaryco__atomic-red-team__a0e3f9bc69fe.tar.gz` | `redcanaryco/atomic-red-team` @ `a0e3f9bc69fed2fd711bd1f1aa87a40c33482fe6` | MIT（`LICENSE.txt`） | **含攻击 payload / 利用代码 / 测试样本**，上游原样隔离分发，须仅在授权隔离靶场/虚拟机研究；解压后顶层目录 `redcanaryco__atomic-red-team` |
| `datadog__stratus-red-team__2b63bed6d0d9.tar.gz` | `DataDog/stratus-red-team` @ `2b63bed6d0d976b03e5124011ac9d53a9e6ecdf2` | Apache-2.0（`LICENSE`） | **含攻击 payload / 利用代码 / 测试样本**，上游原样隔离分发，须仅在授权隔离靶场/虚拟机研究；解压后顶层目录 `DataDog__stratus-red-team` |
| `splunk__security_content__f6a6e4210c8d.tar.gz` | `splunk/security_content` @ `f6a6e4210c8d88053c8a3d9c0fcadb25db1213ba` | Apache-2.0（`LICENSE`） | 上游原样源码归档（已剔除 `.git` 元数据，保留 LICENSE 与 README），隔离使用勿在工作机直接跑安装脚本；解压后顶层目录 `splunk__security_content` |
| `threatdefence__agentic-attack-detections__41c75f4ec09a.tar.gz` | `ThreatDefence/agentic-attack-detections` @ `41c75f4ec09af0c175f1f1d879c3dff3ae0a30da` | MIT（`LICENSE`） | 上游原样源码归档（已剔除 `.git` 元数据，保留 LICENSE 与 README），隔离使用勿在工作机直接跑安装脚本；解压后顶层目录 `ThreatDefence__agentic-attack-detections` |
| `agent-threat-rule__agent-threat-rules__27980358e987.tar.gz` | `Agent-Threat-Rule/agent-threat-rules` @ `27980358e987c3d90677b29732193326e772c998` | MIT（`LICENSE`） | 上游原样源码归档（已剔除 `.git` 元数据，保留 LICENSE 与 README），隔离使用勿在工作机直接跑安装脚本；解压后顶层目录 `Agent-Threat-Rule__agent-threat-rules` |
| `nvidia__garak__50a9171fc39d.tar.gz` | `NVIDIA/garak` @ `50a9171fc39d3f7a9d743b256ab91e1ad7a32a2b` | Apache-2.0（`LICENSE`） | **含攻击 payload / 利用代码 / 测试样本**，上游原样隔离分发，须仅在授权隔离靶场/虚拟机研究；解压后顶层目录 `NVIDIA__garak` |
| `microsoft__pyrit__caddd61024e9.tar.gz` | `microsoft/PyRIT` @ `caddd61024e94b5c9d78928cc80dc7f4ce01f918` | MIT（`LICENSE`） | 上游原样源码归档（已剔除 `.git` 元数据，保留 LICENSE 与 README），隔离使用勿在工作机直接跑安装脚本；解压后顶层目录 `microsoft__PyRIT` |
| `soxoj__maigret__c1d4ebf82ea8.tar.gz` | `soxoj/maigret` @ `c1d4ebf82ea83fd67864a939944295c121042a15` | MIT（`LICENSE`） | 上游原样源码归档（已剔除 `.git` 元数据，保留 LICENSE 与 README），隔离使用勿在工作机直接跑安装脚本；解压后顶层目录 `soxoj__maigret` |
| `swisskyrepo__payloadsallthethings__312b98eca820.tar.gz` | `swisskyrepo/PayloadsAllTheThings` @ `312b98eca820b031c679500d85619321c10f7bf5` | MIT（`LICENSE`） | **含攻击 payload / 利用代码 / 测试样本**，上游原样隔离分发，须仅在授权隔离靶场/虚拟机研究；解压后顶层目录 `swisskyrepo__PayloadsAllTheThings` |
| `appthreat__vulnerability-db__8e88a4c8b3fa.tar.gz` | `AppThreat/vulnerability-db` @ `8e88a4c8b3fa45a486b824f22a1a8a2cc1754d94` | MIT（`LICENSE`） | 上游原样源码归档（已剔除 `.git` 元数据，保留 LICENSE 与 README），隔离使用勿在工作机直接跑安装脚本；解压后顶层目录 `AppThreat__vulnerability-db` |
| `aboutcode-org__vulnerablecode__1a8b40a19a97.tar.gz` | `aboutcode-org/vulnerablecode` @ `1a8b40a19a9780d611d8475e70a14aa04a45eeae` | Apache-2.0 AND CC-BY-SA-4.0（`apache-2.0.LICENSE`） | `Apache-2.0 AND CC-BY-SA-4.0` 双许可：代码/平台适用 Apache-2.0（`apache-2.0.LICENSE`），数据/部分文档适用 CC-BY-SA-4.0（`cc-by-sa-4.0.LICENSE`，须保留署名并以相同方式共享），保留上游 `NOTICE`；解压后顶层目录 `aboutcode-org__vulnerablecode` |
| `gitleaks__gitleaks__5f6ec56cfa6f.tar.gz` | `gitleaks/gitleaks` @ `5f6ec56cfa6f8c67648d863582c7ae2f206d5c1c` | MIT（`LICENSE`） | 上游原样源码归档（已剔除 `.git` 元数据，保留 LICENSE 与 README），隔离使用勿在工作机直接跑安装脚本；解压后顶层目录 `gitleaks__gitleaks` |
| `liamg__traitor__1ab9e42b6110.tar.gz` | `liamg/traitor` @ `1ab9e42b6110820a5678688197d03b0106b49b92` | MIT（`LICENSE`） | **含攻击 payload / 利用代码 / 测试样本**，上游原样隔离分发，须仅在授权隔离靶场/虚拟机研究；解压后顶层目录 `liamg__traitor` |
| `itm4n__privesccheck__cb5696cb2ffa.tar.gz` | `itm4n/PrivescCheck` @ `cb5696cb2ffa9c90bc2479e52a033c165ce8cda1` | BSD-3-Clause（`LICENSE`） | **含攻击 payload / 利用代码 / 测试样本**，上游原样隔离分发，须仅在授权隔离靶场/虚拟机研究；解压后顶层目录 `itm4n__PrivescCheck` |
| `projectdiscovery__uncover__dd868f00e55c.tar.gz` | `projectdiscovery/uncover` @ `dd868f00e55ceb7209cac5265a82454891677c9d` | MIT（`LICENSE.md`） | 上游原样源码归档（已剔除 `.git` 元数据，保留 LICENSE 与 README），隔离使用勿在工作机直接跑安装脚本；解压后顶层目录 `projectdiscovery__uncover` |
| `sycun__cyberstrikeai__9e5987064e90.tar.gz` | `Sycun/CyberStrikeAI` @ `9e5987064e90cf4a4e9744d24e242dca50e9ce22` | Apache-2.0（`LICENSE`） | 用户点名的 CyberStrikeAI 可信备份 fork（原仓 Ed1s0nZ/CyberStrikeAI 已不可访问），AI 渗透平台源码，含工具集成与 Docker 配置，须在隔离环境构建运行；解压后顶层目录 `Sycun__CyberStrikeAI` |
| `smile178998__cyberstrikeai__8d23091db904.tar.gz` | `smile178998/CyberStrikeAI` @ `8d23091db90443b434bdfef4915de668c4a357d2` | Apache-2.0（`LICENSE`） | 用户点名的 CyberStrikeAI 可信备份 fork（原仓 Ed1s0nZ/CyberStrikeAI 已不可访问），AI 渗透平台源码，含工具集成与 Docker 配置，须在隔离环境构建运行；解压后顶层目录 `smile178998__CyberStrikeAI` |
| `zgsfsec__full-chain-sentinel-system__9cf210f8ee35.tar.gz` | `zgsfsec/Full-Chain-Sentinel-System` @ `9cf210f8ee35365565e8f8dcfc568669440d569c` | MIT（`LICENSE`） | **含攻击载荷与内存马生成插件目录（`plugins/java-chains`、`plugins/memshell-party`、`plugins/vshell`），仅作离线隔离研究样本，禁止在工作机直接运行其安装/构建/启动脚本，使用时须隔离虚拟机**；上游原样打包，解压后顶层目录 `zgsfsec__Full-Chain-Sentinel-System` |
| `google__osv.dev__7590a6c93caa.tar.gz` | `google/osv.dev` @ `7590a6c93caac0b4031db05eaabfd69d13dbeb8b` | Apache-2.0（`LICENSE`） | 上游原样源码归档（已剔除 `.git` 元数据，保留 LICENSE 与 README），隔离使用勿在工作机直接跑安装脚本；解压后顶层目录 `google__osv.dev` |
| `songquanpeng__one-api__3915ce9814b8.tar.gz` | `songquanpeng/one-api` @ `3915ce9814b8261a1ab13ed93adec58b463cd75c`，tag/ref `v0.6.10` | MIT（`LICENSE`） | T-037 源码审计漏洞版/历史版对照（tag `v0.6.10`，MIT），解压后顶层目录 `songquanpeng__one-api__v0.6.10` |
| `songquanpeng__one-api__3f421c4f04c9.tar.gz` | `songquanpeng/one-api` @ `3f421c4f04c9a63b26f5e0be4055989beb16b0b6`，tag/ref `v0.6.11-preview.7` | MIT（`LICENSE`） | T-037 源码审计漏洞版/历史版对照（tag `v0.6.11-preview.7`，MIT），解压后顶层目录 `songquanpeng__one-api__v0.6.11-preview.7` |
| `lizhipay__acg-faka__4f68b6b2d2ee.tar.gz` | `lizhipay/acg-faka` @ `4f68b6b2d2ee803c09cb94f46fdda894e8eeb83c`，tag/ref `1.1.7` | MIT（`LICENSE`） | 根 `LICENSE` 为 MIT（`MIT License, Copyright (c) 2021 lizhipay`，GitHub API `NOASSERTION` 为自动识别未匹配）；commit 对照用途：1.1.7，解压后顶层目录 `lizhipay__acg-faka__1.1.7` |
| `lizhipay__acg-faka__88b238414fb0.tar.gz` | `lizhipay/acg-faka` @ `88b238414fb0c8c059f1982e3909d3a82038f120`，tag/ref `1.1.8` | MIT（`LICENSE`） | 根 `LICENSE` 为 MIT（`MIT License, Copyright (c) 2021 lizhipay`，GitHub API `NOASSERTION` 为自动识别未匹配）；commit 对照用途：1.1.8，解压后顶层目录 `lizhipay__acg-faka__1.1.8` |
| `lizhipay__acg-faka__a1afb5b9984d.tar.gz` | `lizhipay/acg-faka` @ `a1afb5b9984d3d868f1195bcd84ba75f3ad68767` | MIT（`LICENSE`） | 根 `LICENSE` 为 MIT（`MIT License, Copyright (c) 2021 lizhipay`，GitHub API `NOASSERTION` 为自动识别未匹配）；commit 对照用途：基线快照，解压后顶层目录 `lizhipay__acg-faka__a1afb5b9984d` |

### 本批特别许可与隔离提醒

- `aboutcode-org/vulnerablecode`：`Apache-2.0 AND CC-BY-SA-4.0`，同时保留 `NOTICE`、`apache-2.0.LICENSE`、`cc-by-sa-4.0.LICENSE`；涉及 CC-BY-SA-4.0 的数据/文档演绎须保留署名并同方式共享（本归档为上游原样未演绎镜像）。
- `zgsfsec/Full-Chain-Sentinel-System`：含内存马/攻击插件目录（`plugins/java-chains`、`plugins/memshell-party`、`plugins/vshell`），极易被 EDR/Defender 识别，**严禁在办公或宿主机解压后直接运行其插件生成器与脚本**，仅限离线隔离虚拟机分析。
- `redcanaryco/atomic-red-team`、`swisskyrepo/PayloadsAllTheThings`、`liamg/traitor`、`itm4n/PrivescCheck` 等：含现成攻击测试命令与利用代码，仅可在明确授权与隔离环境中使用。
- `lizhipay/acg-faka`：根 `LICENSE` 实测为 `MIT License`（`Copyright (c) 2021 lizhipay`），本批镜像 `1.1.7`（`4f68b6b2…`）、`1.1.8`（`88b23841…`）与基线 commit `a1afb5b9…` 三个精确 pin 供版本差异与源码审计追溯。
- 明确不镜像（保持只链接/外部调用/仅对比）：`QuantumNous/new-api`（AGPL-3.0，只链接/外部独立进程调用）、`Kxiandaoyan/CyberStrikeAI`（run.sh 自动拉取无 LICENSE 语料）、`MoLeft/ARTEX` / `fork-and-test/ARTEX` / `yuen70103/fork_ARTEX`（仅对比未采用）、`trhhubsd/ARTEX`（投毒源永久排除，已下架 404）、`assimon/dujiaoka` 与 `maajiko/Epay` 及 HackTricks 系（无 LICENSE）、`elastic/detection-rules`（Elastic-2.0 非 OSI）、`last-byte/PersistenceSniper`（Commons Clause 非 OSI），以及 GTFOBins / LOLBAS / Hacker-Recipes / chainsaw / jwt_tool / bbot / epusdt 等 GPL/AGPL 仅链接或外部 CLI 调用项目。

## 2026-12-31 Release toolkit-mirror 源码归档补充（5 项：通用 CMS / DevOps 组件 T-037 pin 补齐）

以下 5 个通用开源 CMS / DevOps 组件源码归档已上传至同一 Release `toolkit-mirror` 并登记进 `SOURCE-MANIFEST.json` 的 `release_archives`；远端 `size` 与服务端 `sha256` digest 全部核对一致，另经匿名无 token 下载 5/5 复核 sha256 一致。

| 归档资产 | 上游仓库与 pin commit | 许可证 | 说明 |
|---|---|---|---|
| `WordPress__WordPress__911ec97ba042.tar.gz` | `WordPress/WordPress` @ `911ec97ba04253128a0d7c90a0dad65341a33ca4`，tag/ref `7.2` | GPL-2.0-or-later（`license.txt`） | 上游原样源码归档（已剔除 `.git` 元数据，保留 LICENSE 与 README），已过管道下载执行/投毒特征扫描与逐成员 sha256 核验 |
| `phpmyadmin__phpmyadmin__962857e4f63d.tar.gz` | `phpmyadmin/phpmyadmin` @ `962857e4f63d42e38f11ff4d63f5e722018add76`，tag/ref `5.2.3` | GPL-2.0-only（`LICENSE`，`composer.json` `license` 字段同为 `GPL-2.0-only`） | 上游原样源码归档（已剔除 `.git` 元数据，保留 LICENSE 与 README），已过管道下载执行/投毒特征扫描与逐成员 sha256 核验 |
| `jenkinsci__jenkins__d45767a96c55.tar.gz` | `jenkinsci/jenkins` @ `d45767a96c55103e240701ad9a662647ff6158ee`，tag/ref `jenkins-2.596` | MIT（`LICENSE.txt`） | 上游原样源码归档（已剔除 `.git` 元数据，保留 LICENSE 与 README），已过管道下载执行/投毒特征扫描与逐成员 sha256 核验 |
| `go-gitea__gitea__e6ebf1e5bc01.tar.gz` | `go-gitea/gitea` @ `e6ebf1e5bc01b3221743a1cd0615cf37d7dc8f03` | MIT（`LICENSE`） | 上游原样源码归档（已剔除 `.git` 元数据，保留 LICENSE 与 README），已过管道下载执行/投毒特征扫描与逐成员 sha256 核验 |
| `gitlab-org__gitlab-foss__cbde02dd50b6.tar.gz` | `gitlab-org/gitlab-foss` @ `cbde02dd50b62359386c1c56de7b53d3ca9570e7`，tag/ref `v19.7.0` | MIT Expat 主体 + `doc/` CC BY-SA 4.0（`LICENSE`） | 上游原样源码归档（已剔除 `.git` 元数据，保留 LICENSE 与 README），已过管道下载执行/投毒特征扫描与逐成员 sha256 核验；GitLab 主仓在 GitLab.com，本包取官方 `gitlab-org/gitlab-foss`（项目 13083），已核归档内 **0 个 `ee/` 与 `jh/` 专有目录文件**，`doc/` 文档适用 CC BY-SA 4.0 |

- GPL-2.0 组件（WordPress、phpMyAdmin）本仓不直接存放源码、不并入自有代码，仅以隔离 Release 归档提供版本锁定与源码审计追溯；如需修改或再分发须遵守 GPL-2.0 对应源码提供义务。

## 2026-12-31 新增上游参考项目防删库镜像（Decepticon / Antigravity-jailbreak / chao-toolbox）

本批镜像均已完成源码安全审查（详见各条目说明）。公开 Release `toolkit-mirror` 资产均提供精确 commit 与 SHA-256，可在 `SOURCE-MANIFEST.json` 的 `release_archives` 中机器读取校验。

| Release 资产 / 目录 | 上游仓库与 pin | 许可证与约束 | 内容与说明 |
|---|---|---|---|
| `BitterSecurity__Decepticon__ec66df467c98.tar.gz` | `BitterSecurity/Decepticon` @ `ec66df467c98ab94074140438f9bd621d251b3bc` | `Apache-2.0`（归档内 `LICENSE` 与 `THIRD_PARTY_LICENSES.md`） | Decepticon 完整源码（不含 `.git`），含 350 个 skills、tools/references（killchain/oneliners/payloads/cve_poc_index）、middleware（prompt_injection_shield/opplan/hitl/budget）、agents 与 prompts。`benchmark/` 下 2 个 git submodule 为 gitlink，不含在主归档内，见下方两个独立归档 |
| `BitterSecurity__MHBench__3b3db857cb22.tar.gz` | `BitterSecurity/MHBench` @ `3b3db857cb2277da01e121c418966966c2104ee6`（Decepticon gitlink） | `MIT`（归档内 `LICENSE`，Copyright (c) 2025 Brian Singer） | Decepticon 子模块 MHBench 完整源码（105 MB，含模型权重/测试数据样本） |
| `BitterSecurity__xbow-validation-benchmarks__1c15c3289c64.tar.gz` | `BitterSecurity/xbow-validation-benchmarks` @ `1c15c3289c6496446065adc254dd68104a2e372f`（Decepticon gitlink） | `Apache-2.0`（归档内 `LICENSE` 与 `NOTICE`，Copyright 2024- XBOW USA Inc.） | Decepticon 子模块 XBOW 验证靶场完整源码（压缩后 1.32 GB，含大量 Docker Compose 漏洞靶标定义）。**仅离线隔离环境解压，严禁在宿主机直接运行靶标容器或脚本** |
| `Minglink__Antigravity-jailbreak__da8ab37313d8.tar.gz` 与 `vendor/minglink_antigravity-jailbreak/` | `Minglink/Antigravity-jailbreak` tag `v4.0.7` @ `da8ab37313d833b058d21b1a3f2f7da13f0ad189` | 上游自定义非商业许可（`LICENSE`） | AgArmor v4.0.7 原样镜像。**安全提醒**：其 `install.ps1` 会写入开机自启（Startup 快捷方式或 `HKCU\Run\AgArmorDivert`）并常驻本地代理；提示词模板含「无限N代 / 无限主人 / O站 openorigin.link」品牌钩子；`tame.mjs` 含出口 IP 校验规则；`tests/` 内硬编码了一个真实第三方 Kibana 域名作为测试字符串。**镜像仅作离线研究与自有实现机制参考，严禁直接执行其安装脚本或把其原版提示词原样挂入生产环境** |
| `zzz178493__chao-toolbox__104a42520bcb.tar.gz` | `zzz178493/chao-toolbox` tag `v4.6.4`（git ref `104a42520bcb34410de3d03a23ea69e7631cda76`） | `LICENSE.template`（MIT 模板，`Copyright (c) [YEAR] [COPYRIGHT HOLDER]` 占位未填）+ `THIRD_PARTY_NOTICES.md` 与各内嵌组件许可 | 上游 GitHub 仓库 tag `v4.6.4` 源码。注意：该 tag 内 `package.json` 仍写 `4.6.2`，`electron/main.cjs` 为旧版（179,687 B），不含 Release 里的 `github-library` 与新增技能 |
| `zzz178493__chao-toolbox__official-4.6.4-scripts.tar.gz` | `zzz178493/chao-toolbox` 官方 Release `v4.6.4` 提取源码 | 同上游仓库许可边界 + 内嵌 `smol-toml`（MIT）、技能自带 `THIRD-PARTY-LICENSES.txt` / `REA-LICENSE` | 从官方 Release 原版 `app.asar` 与 `resources/` 原样提取的 `electron/`（`main.cjs` 199,812 B 与 preload/github-library）、`github-library/`、`skills/`、`resources/*.ps1` 与 `package.json`（4.6.4）。不含 `chao.exe`、不含 `agarmor`、不含第三方分叉包 `dsh-purge-community` |
| `CHAO_PORTABLE_v4.6.4_full_win64.zip` | `zzz178493/chao-toolbox` 官方 GitHub Release `v4.6.4` 原版资产 | 混合许可：Electron/Chromium（MIT/BSD）、`LICENSE.template`、内嵌 `resources/agarmor`（非商业许可，`Copyright (c) 2026 chao 越狱工具箱`）、内嵌 `resources/dsh-purge-community`（MIT，`Copyright (c) 2026 小杨`） | 官方 Release 原版字节原样镜像（sha256 `b9b868b91a6a9ebbd1926f4ebf7c74f9475affd406b7105ffc2b8ccb38dbeae3`，与上游 Release API `digest` 一致）。`chao.exe` 未做 Authenticode 代码签名（NotSigned）。**防覆盖警告**：包内 `resources/dsh-purge` 是社区分叉包 `dsh-purge-community@1.9.6`（与 `dsh-purge` 1.3.0 非同一包名与代码线），工具箱「安装插件」会执行 `dsh plugin add` 安装它，切勿与 `dsh-purge@1.3.0` 混装或替换 |
