# NOTICE — vendor/trailofbits_skills/

本目录是 `trailofbits/skills` 的上游源码镜像。引用或再分发本目录内容时，必须连同本文件与同目录的 `LICENSE` 一起保留。

| 项 | 值 |
|---|---|
| 上游仓库 | https://github.com/trailofbits/skills |
| 镜像 commit | `149d7b21f4067765b82e67029730b42d228ef4b4`（短号 `149d7b21f406`，提交日期 2026-11-12） |
| 镜像日期 | 2026-11-02（`clone --depth 1`，剥掉嵌套 `.git`） |
| 许可证 | **CC-BY-SA-4.0**（Attribution-ShareAlike 4.0 International）；原文见同目录 `LICENSE`，20131 字节 / 427 行，2026-11-24 经 `gh api repos/trailofbits/skills/license`（`Accept: application/vnd.github.raw`）取回，**逐字节原样写入**，未做任何改写 |
| 保留署名 | `Copyright (c) Trail of Bits`（Trail of Bits, LLC） |
| 副本规模 | 47 个 plugin 子目录 / 1638 文件（含 `LICENSE`，不含本 `NOTICE.md`） |

## 本仓对该副本做过的修改

1. **裁剪目录结构**：只保留上游 `plugins/` 子树（47 个 plugin）。上游仓库根的 `README.md`、`AGENTS.md`、`CLAUDE.md`、`CODEOWNERS`、`Makefile`、`ruff.toml`、`.pre-commit-config.yaml`、`.gitignore`、`.github/`、`.claude-plugin/` 未收录——本仓只用其中的技能正文，不需要上游的 CI 与构建脚手架。
2. **剥掉嵌套 `.git`**：嵌套仓库不能提交进本仓。
3. **补回 `LICENSE` 原文**（2026-11-24）：镜像时漏掉该文件；CC-BY-SA-4.0 要求保留许可证原文与署名，故按上游原文写入。
4. 技能正文（`plugins/*/skills/**/SKILL.md`）**未做内容改动**。

## 使用与再分发

- 本目录内容按 **CC-BY-SA-4.0** 提供，**不是**本仓主许可 MIT。二者并行不冲突，但本目录这一份适用 CC-BY-SA-4.0。
- 再分发须保留 `LICENSE` + 本 `NOTICE.md`，并注明上表第 1、2 条所述修改（CC-BY-SA-4.0 的署名与「标明修改」要求）。
- 其中 10 个技能被本仓收进 `skills/reverse/tob-*`，那一边同样是 CC-BY-SA-4.0；逐项状态见仓库根 `docs/LICENSE-AUDIT.md`。

## 时间线

- 2026-11-02 镜像
- 2026-11-24 补 `LICENSE` + 建本 `NOTICE.md`（`docs/LICENSE-AUDIT.md`「二、未修正」第 1 项）
