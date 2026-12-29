# 许可与署名说明（LICENSES-NOTICE）

本仓库为第三方上游源码与二进制的镜像合集，**各子目录/资产适用其自身许可证，互不覆盖**（本仓库不整体套用单一 MIT 许可）。

## 需要特别注意非商业 / 同方式共享 / Copyleft 条款的目录

| 目录 / 归档 | 许可证 | 关键约束（摘要，具体以目录内 LICENSE 原文为准） |
|---|---|---|
| `vendor/minglink_antigravity-jailbreak/` | 上游自定义非商业许可 | 禁止商业使用与收费分发；允许非商业原样转发，但必须附带许可证全文与原作者署名 |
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
