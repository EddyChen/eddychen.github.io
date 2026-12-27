# 随手记 · 语音输入 + LLM 整理设计（短版）

日期：2026-12-27 · 状态：待批准

## 意图与原因

用户大部分时间在手机上记录：打开「随手记」页面，用手机输入法的语音转文字对着一段原始文字说话，
点一下按钮，由 LLM 把这段口语化、信息密度高的文字整理成结构化 Markdown 笔记，确认后存入
GitHub 私有仓库 `EddyChen/notes`（沿用现有 frontmatter + catalog 机制）。

不做 ASR / 语音识别——语音转文字交给手机本地输入法，本站只处理转写后的文本。

## 目标

1. 随手记页改为两段式：① 一个大输入框 + 「整理成笔记」按钮；② 生成后的可编辑确认区。
2. 调用 OpenRouter（用户已定）整理文本，输出 title / tags / category / summary / markdown。
3. OpenRouter API key 只存用户设备浏览器 localStorage，绝不进仓库、日志或任何服务器。
4. 免费模型池不稳定时的容错：主模型 429 自动换备用模型，全部失败给友好提示且不丢原文。
5. 保留原手写 Markdown 能力（入口降级为一个链接），不破坏现有保存 / 预览 / 索引逻辑。

## 非目标

- 流式输出（v1 非流式 + 加载态；觉得慢再升级）。
- 多模型选择 UI、prompt 自定义、笔记自动发布（保存即走现有 saveNote 流程）。
- 后端代理、数据库、账号体系（维持纯静态 SPA）。

## 反目标（做了即失败）

- API key 出现在仓库代码、构建产物、Git 历史或错误日志里。
- 未经用户确认就把 LLM 输出直接写入 GitHub（语音转写必有错字，必须过一次眼睛）。
- 整理失败时清空或丢失用户输入的原文。

## 约束（实测结论，2026-12-27）

- GitHub Models 已于 2026-07-30 全面退役（官方文档确认），GitHub 无可用免费 LLM 接口，故用 OpenRouter。
- OpenRouter CORS 实测 `access-control-allow-origin: *`，浏览器可直调 `POST /api/v1/chat/completions`。
- 主模型 `~z-ai/glm-latest:free`（别名，实际路由到 `z-ai/glm-5.3:free`）：ID 有效，但共享免费池频繁 429
  （实测当日 4 次全部 429，报错为上游 overloaded，属暂时性）。
- 备用模型 `nvidia/nemotron-3.5-lightning:free` 实测可用（200，3–6s），支持 `response_format: json_object`
  并返回规范 JSON；它是推理模型，思考过程消耗 token，`max_tokens` 需 ≥2500 才能产出正文。
- OpenRouter 免费档有每日请求限额，个人记笔记量级足够；不够时充值 $10 可显著提升。
- 站点为纯静态 GitHub Pages，无后端可用——这是 key 只能放 localStorage 的根本原因。

## 实现方案（考虑过的路径）

- **A. 浏览器直调 OpenRouter，key 存 localStorage（选用）**：与现有 GitHub PAT 完全相同的安全模型——
  key 只存在用户自己设备，由浏览器发给服务商 HTTPS 接口，不进仓库。泄露半径小：LLM key 最多被白嫖
  推理额度（可在 OpenRouter 后台设消费上限），远小于可写仓库的 PAT。零新增基础设施。
- B. GitHub Actions 代理（key 放仓库 Secrets，前端触发 workflow 整理并直接 commit）：key 彻底离开浏览器，
  但每条笔记多 10–60s 延迟、workflow + 轮询 + catalog 同步复杂度翻倍，且触发仍需要浏览器里的 PAT——
  安全增量有限、代价大，否决。
- C. key 硬编码进站点代码：绝对否决（站点是公开仓库）。

## 详细设计

### 1. WriteView 两段式（用户委托我决定，批准即确认）

```
阶段一（默认）                        阶段二（整理完成后，全部可编辑）
┌────────────────────────────┐    ┌────────────────────────────┐
│ 说点什么，或随便打一段…        │    │ 标题 / 标签 / 分类 / 摘要       │
│ （大 textarea，autofocus）    │    │ （现有字段，AI 预填）          │
│                            │    │ ┌────────────────────────┐ │
│  [✨ 整理成笔记]             │    │ │ Markdown 正文（可编辑）    │ │
│                            │    │ └────────────────────────┘ │
│  手写 Markdown →（链接）      │    │ [保存] [重新整理] [返回修改原文] │
└────────────────────────────┘    └────────────────────────────┘
```

- 阶段一只有一个 textarea + 一个按钮；未配置 OpenRouter key 时点击提示去设置页（复用 PAT 的 need-auth 模式）。
- 「手写 Markdown」直达现有编辑器，保留旧能力。
- 阶段二复用现有 editor 表单与桌面端右侧实时预览；「重新整理」用原文重跑；「返回」回到原文（内容保留）。
- 整理中：按钮禁用 + 「整理中…」，超时 60s（AbortController）。

### 2. 新增 `src/lib/llm.ts`

- `organizeNote(raw: string, apiKey: string): Promise<NoteDraft>`。
- 模型回退链：`['~z-ai/glm-latest:free', 'nvidia/nemotron-3.5-lightning:free']`，
  429 / 5xx / 网络错误时顺序换下一个；全部失败抛「免费模型池繁忙，请稍后重试」（原文不丢）。
- `response_format: { type: 'json_object' }` + 中文 system prompt：要求只输出
  `{title, tags[], category: dev|life|tools, summary, markdown}`；markdown 内可分小标题、列表。
- 解析容错：剥 code fence、截取首个 `{` 到末个 `}`；JSON 解析失败抛错走重试提示。
- 请求带 `X-Title` 归因头（站点名）；`max_tokens: 2500`。
- 401 → 「API Key 无效，请检查设置页」。

### 3. 设置页新增「AI 整理」区块

- OpenRouter API key：password 输入 + 保存 / 清除，存 localStorage `nn.openrouter`
  （与 `nn.token` 同模式），一行说明「仅保存在本机浏览器，不会上传到任何仓库或服务器」。

### 4. 保存链路

完全复用 `saveNote()`（frontmatter dump、同名碰撞后缀、catalog 合并、GitHub Contents API），零改动。

### 5. 测试与交付

- 新增 `llm.spec.ts`（mock fetch）：JSON 解析 / 剥 fence、429 回退到备用、401 报错映射、全失败抛错。
- 更新 `WriteView.spec.ts` 覆盖两段式切换；全量 `vitest` 保持绿。
- `vue-tsc` + build 通过；README 同步「随手记」与设置页说明。
- 部署：push master 由 GitHub Pages 自动发布（推送时机听用户的）。

### 6. 安全事项（用户动作）

- 本次对话中用户已明文贴出 OpenRouter key；建议功能落地后在 OpenRouter 后台轮换一次，
  新 key 只通过设置页输入手机浏览器。本仓库任何文件（含本文档）不得出现该 key。
- 遗留提醒：2026-12-26 贴出的 GitHub PAT 仍待吊销重建（与本改动无耦合，重建时只需 notes 仓库 Contents 权限）。

## 留给建造者决定的部分

- system prompt 的具体措辞、tags 数量上限（建议 ≤5）、错误文案细节。
- 阶段二是否默认折叠标签/分类高级字段（实现时以手机单栏体验为准）。