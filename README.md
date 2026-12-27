# 月下爲君 · 个人知识库

零后端的个人工具站：知识库 + 随手记。静态前端托管在 GitHub Pages，笔记以 Markdown 存在私有仓库 `EddyChen/notes`，站点通过 GitHub API + PAT 读写。无外部数据库、无服务器。

## 技术栈

Vue 3 + Vite + TypeScript + Vue Router（hash 模式）· markdown-it + DOMPurify + highlight.js + markdown-it-anchor · Fuse.js · GitHub Actions 部署。

## 本地开发

```bash
npm install
npm run dev      # 开发服务器（热更新）
```

## 测试与构建

```bash
npm test         # Vitest 全套件
npm run build    # 类型检查（vue-tsc）+ 构建，产出 dist/
```

## 部署

推送到 `master`（仓库默认分支）后，GitHub Actions 自动构建并部署到 GitHub Pages。

前置条件：仓库 **Settings → Pages → Build and deployment → Source** 需设为 **GitHub Actions**。

构建产物**不提交进 git**——Actions 上传 `dist/` 作为 artifact 部署，仓库历史始终只有源码。

## 配置：GitHub PAT

站点通过 Fine-grained PAT 读写 notes 仓库：

1. GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token。
2. **Repository access** 只选 `EddyChen/notes`。
3. **Permissions** → Contents 设为 **Read and write**。
4. 生成后粘贴进站点「设置」页（存浏览器 localStorage，只发往 `api.github.com`；所有笔记 Markdown 渲染前过 DOMPurify 消毒）。

## 配置：OpenRouter API Key（AI 整理）

随手记页的「✨ 整理成笔记」调用 OpenRouter，把口语化的原始文字（常为手机语音输入）整理成结构化 Markdown 笔记：

1. 在 openrouter.ai/keys 获取 key（免费）。
2. 粘贴进站点「设置」页的「AI 整理」区块。
3. key 仅存浏览器 localStorage（`nn.openrouter`），由浏览器直发 `openrouter.ai`，不进任何仓库或服务器。

整理模型：`nvidia/nemotron-3.5-lightning:free`（推理模型，单次约 40–70 秒属正常；GLM 免费模型池因全天 429 已于 2026-12-27 摘除）。池繁忙（429）、连不上或超时时会如实提示归因（「池繁忙」/「无法连接」/「响应超时」），原文保留在输入框不丢。

## 随手记用法

手机打开「随手记」→ 对着大输入框说话（用输入法的语音键）或随便打一段口语 → 点「✨ 整理成笔记」→ 生成的标题/标签/分类/摘要/正文全部可编辑 → 确认后点「保存」原子提交进 notes 仓库。也可以点「手写 Markdown」直接用传统编辑器书写。

## notes 仓库结构（`EddyChen/notes`）

```text
catalog.json        # 派生索引（站点读写；可在站点「重建索引」）
dev/                # 文件夹 = 分类
  YYYY-MM-DD-slug.md
life/
tools/
assets/             # 笔记配图（二期）
```

每篇笔记的 frontmatter：

```yaml
---
title:
date: YYYY-MM-DD
tags: []
summary:
---
```

## 首次初始化

notes 仓库当前为空，运行种子脚本创建 `catalog.json` + 一篇示例笔记（兼容空仓库首次提交）：

```bash
GITHUB_TOKEN=*** node scripts/seed-notes.mjs
```

可选 env 覆盖：`NOTES_OWNER`（默认 EddyChen）、`NOTES_REPO`（默认 notes）、`NOTES_BRANCH`（默认 main）。

## 分期

- **一期（当前）**：设置页(PAT + OpenRouter Key) / 首页(简介+索引+元数据搜索) / 笔记阅读(渲染+TOC) / 随手记(语音→LLM 整理→原子提交) / catalog 维护。
- **二期**：编辑已有笔记、标签体系、笔记配图、PWA、全文搜索。
- **三期**：KaTeX / Mermaid、主题、统计。