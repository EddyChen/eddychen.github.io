# 个人工具站（知识库 + 随手记）设计文档

- 日期：2026-12-26
- 状态：已纳入用户答复（2026-12-26），待批准
- 仓库：`eddychen.github.io`（前端）+ `eddychen/notes`（数据，私有）

## 1. 意图与背后的原因

给自己搭一个个人的工具站，核心是两件事：

- **知识库**：沉淀笔记（技术、生活、工具等），随时能看、能查。
- **随手记**：想到什么马上记下，能持久化、跨设备访问。

主要用户是我自己（单人），希望随时可访问。关键约束：**不使用外部数据库**。

选这个形态的原因：GitHub 我已经在用（代码、身份），github.io 静态托管 + 私有仓库存数据，能得到"零后端、零服务器维护、数据可移植"，同时满足"不要外部数据库"。

## 2. 目标 / 非目标 / 反目标

**目标**
- 静态前端托管在 github.io，零后端。
- 笔记以 Markdown 存在私有仓库 `eddychen/notes`：文件夹=分类，frontmatter=属性，`catalog.json`=索引。
- 站点功能：首页（简介+索引）、笔记列表、笔记阅读（Markdown 渲染+目录）、随手记编辑器、客户端搜索、设置页（PAT）。
- 写入走 GitHub API，`.md` 与 `catalog.json` 同一 commit 原子更新。
- 移动端友好（二期做 PWA）。

**非目标**
- 多用户 / 注册 / 权限体系（单人，PAT 足够）。
- 实时协作。
- 复杂关系查询 / 结构化数据（那是数据库的活，这里用 Markdown+索引）。
- 服务端渲染 / 服务端逻辑。

**反目标**（哪怕技术上能做，做到这些也算失败）
- 引入外部数据库（Supabase / Firebase 等）。
- 把构建产物提交进 git 历史。
- 把 token 放进公开代码，或发往 `api.github.com` 以外的地方。

## 3. 约束

- github.io 只服务静态内容，无服务端执行。
- 私有仓库数据只能靠带 token 的 GitHub API 读写；**不能用公共 CDN**（jsDelivr 等不服务私有仓库）。
- Fine-grained PAT 有有效期（上限 1 年），需定期更换；token 存 localStorage 存在理论 XSS 面（缓解：DOMPurify + 单人站）。
- GitHub API 有速率限制（带 token 5000 次/小时），个人量级足够。
- 国内访问 github.io / api.github.com 时好时坏（用户已知悉并接受）。
- Vue 3 + Vite + TS 需要构建；部署走 GitHub Actions。

## 4. 实现方案（选项对比）

**方案 A：Git 当数据库 + 零后端（采纳）**
- 笔记=私有仓库 Markdown；站点经 GitHub API 读写；`catalog.json` 做索引；写入用 git database API 把 `.md`+索引原子提交。
- 优点：零外部依赖、零服务器维护、数据是纯 Markdown+git 永远可移植、无锁定、版本历史/回滚白送。
- 缺点：token 存浏览器（XSS 面，可缓解）；依赖 GitHub 可达性；需创建 PAT。
- **这是用户选定的方案。**

**方案 B：Supabase（备选，未采纳）**
- 真 Postgres + 认证 + 存储，SDK 成熟。
- 未采纳原因：① 是外部数据库（违背核心约束）；② 免费项目 7 天不活跃自动暂停（笔记站常隔段时间不用，恢复要手动，烦）；③ 数据在别人库里，迁移要导出。

**方案 C：纯浏览器存储 localStorage/IndexedDB（未采纳）**
- 数据只在一台设备上，不满足"随时可访问/跨设备"。只适合当缓存，不能当主存储。

**前端框架子决定（A 内部）**
- A1：Vue 3 + Vite + TS + Actions 构建部署（**采纳**）——用户熟 Vue，运行时数据需要多视图共享状态，开发体验好。
- A2：零构建纯静态（Vue 走 CDN）——更省但没 TS/单文件组件，写起来糙。未采纳（用户是开发者，值得这点工具链）。

## 5. 架构细节

### 5.1 仓库划分
- `EddyChen/eddychen.github.io`（公开）：前端源码 + 构建配置 + Actions workflow。**Pages 发布源已切到 GitHub Actions**（用户已配置完成）。
- `EddyChen/notes`（私有）：笔记数据。**已确认存在，当前为空仓库**——实现第一步需初始化（建 `catalog.json`、分类目录、首篇示例笔记）。SSH 地址 `ssh://git@ssh.github.com:443/EddyChen/notes.git`（本机 22 端口不通，走 443）。

### 5.2 notes 仓库结构
```
notes/
├── catalog.json        # 派生索引
├── dev/                # 文件夹 = 分类
│   └── YYYY-MM-DD-slug.md
├── life/
├── tools/
└── assets/             # 笔记配图（二期）
```
每篇笔记 frontmatter：
```yaml
---
title:
date:
tags: []
category:
summary:
---
```

### 5.3 catalog.json（索引）
- 字段：`path`、`title`、`date`、`tags`、`category`、`summary`、`sha`（可选）。
- 维护：站点写笔记时同一 commit 更新；提供"重建索引"按钮全量重扫（兜底 GitHub 网页/电脑直接改笔记造成的不同步）。

### 5.4 数据流与 API
- 读：`GET /repos/{owner}/notes/git/trees?recursive=1` 拿文件清单；再 `GET` 单篇内容。
- 写：git database API——create blob → update tree → create commit，把 `.md` + `catalog.json` 原子提交。
- 认证：`Authorization: Bearer <PAT>`。

### 5.5 站点页面（Vue Router hash 模式）
1. `/` 首页：个人简介（名字 **月下爲君** + 仓库地址链接；头像/一句话留占位可后续补）+ 索引区（最近笔记、按分类、按标签、搜索框）。
2. `/notes` 列表：按分类/标签筛选，卡片列表（标题/日期/摘要）。
3. `/note/:slug` 阅读：渲染 Markdown + 目录（TOC）+ 编辑入口。
4. `/write` 随手记：编辑器（标题/标签/分类 + Markdown + 实时预览），保存即提交。
5. `/settings` 设置：填 PAT + 校验、notes 仓库名、主题。

### 5.6 技术栈清单
- Vue 3 + Vite + TypeScript
- Vue Router（hash 模式，github.io 免配 404）
- 状态：composable（小状态，暂不引入 Pinia）
- markdown-it（解析）+ DOMPurify（消毒，**必须**）+ highlight.js（代码高亮）
- Fuse.js（客户端模糊搜索）——**一期只搜元数据+摘要**（读 `catalog.json`，秒出、零额外请求）；全文搜索放二期（懒加载全部 .md + 缓存）。用户已确认。
- GitHub Actions（build + `deploy-pages`）
- 可选三期：KaTeX（公式）、Mermaid（图表）、Shiki（高质量高亮）

### 5.7 安全
- PAT 只对 notes 仓库授 **Contents: Read/Write**。
- 所有 Markdown 渲染前过 DOMPurify。
- token 只发往 `api.github.com`。
- 明说 XSS 面，单人站可接受。

### 5.8 分期
- **一期 MVP**：设置页(PAT) + 首页(简介+索引+搜索) + 笔记阅读(渲染/TOC) + 随手记(新建+提交) + catalog 维护。**不含配图。**
- **二期**：编辑已有笔记、标签体系、笔记配图（API 拉取→blob URL）、PWA。
- **三期**：KaTeX/Mermaid、主题、统计。

## 6. 用户自己定下的部分（"怎么做"里他们拍的板）
- 用 Git 当数据库、不用外部数据库（用户明确要求）。
- 前端用 Vue 3 + Vite + TS，部署走 Actions（用户确认"只推源码 OK"）。
- 一期不含配图（用户确认）。

## 7. 留给建造者决定的部分
- UI 具体布局/样式（默认简洁卡片风，亮/暗主题）。
- 是否引入 Pinia（小状态，倾向 composable，建造者定）。
- highlight.js 语言集、markdown-it 插件选型细节。
- 搜索用 Fuse.js 还是简单包含匹配（倾向 Fuse.js）。
- catalog.json 具体字段、错误处理/重试策略。
- PWA manifest / 图标细节。

## 8. 开放问题的处理结果（2026-12-26 用户已答复）
- **notes 仓库**：`EddyChen/notes` 已存在、当前为空 → 实现时加初始化步骤（`catalog.json` + 分类目录 + 首篇笔记）。
- **搜索范围**：一期只搜元数据+摘要，全文搜索二期 → 已定。
- **Pages 发布源**：用户已切到 GitHub Actions → 前置完成。
- **首页简介**：名字"月下爲君" + 仓库地址链接 → 已采用（头像/一句话留占位）。
- **分类规划**：`dev / life / tools` 作为初始分类（分类只是文件夹，按需增删，成本低）。

## 9. 建造者已做的决定（标注供核对）
- 一期只交付 MVP，架构为二期（配图 blob、编辑冲突、全文搜索、PWA）预留扩展点，避免返工。
- notes 仓库为空 → 实现第一步做初始化（`catalog.json`、`dev/life/tools` 目录、首篇示例笔记）。
- 首页简介链接默认指向 notes 仓库（`https://github.com/EddyChen/notes`），做成可配置，想换目标改一行即可。
- 头像/一句话介绍留占位，用户后续补素材。