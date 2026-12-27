# 随手记 · 语音输入 + LLM 整理 实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 subagent-driven-development（推荐）或 executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 随手记页改为「语音输入框 → LLM 整理 → 确认保存」两段式，通过 OpenRouter 免费模型把口语化原始文字整理成结构化 Markdown 笔记存入 GitHub notes 仓库。

**架构：** 纯静态 SPA 零新增依赖。新增 `src/lib/llm.ts`（纯函数，fetch 直调 OpenRouter，模型回退链 + JSON 解析归一化）；`src/stores/auth.ts` 增加 llmToken 的 localStorage 存取（与现有 PAT 同模式，键 `nn.openrouter`）；`WriteView.vue` 重排为两段式并复用现有 `saveNote()`；设置页加 key 输入区块。

**技术栈：** Vue 3 + TypeScript + Vite + vitest/@vue/test-utils（全部为仓库现有依赖）

**规格：** `docs/superpowers/specs/2026-12-27-voice-note-llm-design.md`（commit 57ecac4）

## 全局约束

- 开工前按 using-git-worktrees 技能建隔离工作区（分支如 `feat/voice-note-llm`）。
- **任何 API key / PAT 字面量不得出现在仓库文件、构建产物、Git 历史或日志中**；每次 commit 前 `git diff --cached | grep -i 'sk-or-v1\|ghp_'` 必须无输出。测试一律用假 key（如 `test-key`）。
- 不新增 npm 依赖；LLM 调用用原生 `fetch`。
- 模型回退链顺序固定：`['~z-ai/glm-latest:free', 'nvidia/nemotron-3.5-lightning:free']`；`max_tokens: 2500`（nemotron 是推理模型，思考消耗 token，低于 2500 会 content 为 null）；请求超时 60s（AbortController）。
- 仅当响应为 429、5xx 或网络/超时错误时才尝试下一个模型；401 及其他 4xx 直接抛错（换模型无意义）。
- `category` 只允许 `dev|life|tools`，越界归一化为 `dev`；`tags` 上限 5 个；`markdown` 为空视为解析失败。
- 原始文字不做截断（个人笔记体量远小于 OpenRouter 输入上限）。
- 保存链路完全复用 `src/stores/notes.ts` 的 `saveNote()`，该文件零改动。
- 错误文案用中文，风格与现有站点一致（如「保存失败：xxx」）。
- 测试命令：`npm test`（vitest run）；类型与构建：`npm run build`（vue-tsc --noEmit && vite build）。

## 审查重点（Review Focus）

1. **原文为空或纯空白时点「整理成笔记」**——期待：按钮禁用或提示先输入内容，不发空请求（任务 3 测试钉住）。
2. **模型幻觉字段**：category 越界、title 缺失、tags 不是数组、JSON 裹在代码围栏里——期待：归一化或容错解析，不崩溃、不把脏数据写进仓库（任务 1 测试钉住）。
3. **免费模型池全忙（两个模型都 429）**——期待：友好提示「模型池繁忙，请稍后重试」，且输入框里的原文原样保留（任务 1 + 任务 3 测试钉住）。
4. **key 无效或过期（401）**——期待：明确提示去设置页检查 OpenRouter key，而不是展示原始 JSON 错误（任务 1 测试钉住）。
5. **用户在设置页清除 key 后回到随手记**——期待：点整理时提示「请先在设置页配置 OpenRouter API Key」（任务 2/3 测试钉住）。

---

### 任务 1：`src/lib/llm.ts` — OpenRouter 整理调用（回退链 + 解析归一化）

**文件：**
- 创建：`src/lib/llm.ts`
- 创建：`src/lib/llm.spec.ts`

- [ ] **步骤 1：编写失败的测试 `src/lib/llm.spec.ts`**

用 `vi.stubGlobal('fetch', mockFetch)` 模拟响应。固定断言（取值照抄规格）：

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { organizeNote, LLM_MODELS } from './llm'

const okResponse = (content: string) => ({
  ok: true, status: 200,
  json: async () => ({ choices: [{ message: { content } }] }),
})
const draft = { title: '银行与火锅', tags: ['bank', 'hotpot'], category: 'life', summary: '办卡吃火锅', markdown: '# 银行与火锅\n办卡吃火锅。' }

describe('organizeNote', () => {
  it('POSTs to OpenRouter with primary model, json_object format and max_tokens 2500', ...)
  // 断言 fetch 的 url === 'https://openrouter.ai/api/v1/chat/completions'、method 'POST'、
  // headers.Authorization === 'Bearer test-key'、headers['X-Title'] === '月下爲君'、
  // body.model === LLM_MODELS[0]、body.response_format === { type: 'json_object' }、body.max_tokens === 2500

  it('parses a valid JSON draft', ...)
  // fetch 返回 okResponse(JSON.stringify(draft)) → resolves 等于 draft（tags/category 原样）

  it('strips code fences and surrounding prose before parsing', ...)
  // content = '```json\n' + JSON.stringify(draft) + '\n```前缀废话' → resolves 等于 draft

  it('falls back to the second model on 429', ...)
  // 第一次 fetch 返回 { ok:false, status:429, json:async()=>({error:{message:'rate limited'}}) }，
  // 第二次返回 okResponse(JSON.stringify(draft)) → resolves draft，且 fetch 被调 2 次、第二次 body.model === LLM_MODELS[1]

  it('throws pool-busy message when all models fail', ...)
  // 两次都 429 → rejects，message 匹配 /繁忙|稍后重试/

  it('throws key-invalid message on 401 without retrying', ...)
  // 返回 401 → rejects，message 匹配 /API Key|key/i，且 fetch 只被调 1 次

  it('normalizes out-of-range category to dev, truncates tags to 5, falls back missing title', ...)
  // content 含 category:'other'、tags 6 个、无 title → resolves 中 category==='dev'、tags.length===5、
  // title === raw 的前 16 字

  it('throws parse error when markdown missing or empty', ...)
  // content = '{"title":"T"}' → rejects，message 匹配 /解析|重试/
})
```

- [ ] **步骤 2：运行测试验证失败**

运行：`npm test -- llm`
预期：FAIL，`Cannot find module './llm'`

- [ ] **步骤 3：实现 `src/lib/llm.ts`**

确切签名与固定取值：

```ts
export interface NoteDraft {
  title: string
  tags: string[]
  category: string // 'dev' | 'life' | 'tools'
  summary: string
  markdown: string
}
export const LLM_MODELS: readonly string[] = ['~z-ai/glm-latest:free', 'nvidia/nemotron-3.5-lightning:free']
export async function organizeNote(raw: string, apiKey: string): Promise<NoteDraft>
```

实现要点（函数体由实现者写）：
- SYSTEM_PROMPT 逐字使用：

```
你是一名笔记整理助手。用户会给你一段口语化的原始记录（可能来自语音输入，含错字与冗余）。请将其整理为一篇结构化中文笔记，只输出一个 JSON 对象，不要输出任何其他文字或代码围栏标记：
{"title": "笔记标题（不超过 20 字）", "tags": ["3-5 个简短标签"], "category": "dev|life|tools 三选一", "summary": "一句话摘要（不超过 50 字）", "markdown": "整理后的 Markdown 正文"}
要求：markdown 保留原始信息的全部要点，可用小标题、列表分段；修正明显的语音转写错字；不要编造原文没有的事实。
```

- messages 为 `[{role:'system',content:SYSTEM_PROMPT},{role:'user',content:raw}]`。
- 解析：取 `content`，剥 ```` ```json ````/```` ``` ```` 围栏，截取首个 `{` 到末个 `}` 后 `JSON.parse`；再归一化（category 白名单、tags 过滤非字符串并 slice(0,5)、title 缺失取 raw 前 16 字、markdown trim 后为空则抛「整理结果解析失败，请重试」）。
- 回退循环：按 LLM_MODELS 顺序；429/5xx/网络错误/超时 → 下一个；401 → 抛「OpenRouter API Key 无效，请到设置页检查」；其他 4xx → 抛带 status 的错误；全部失败 → 抛「免费模型池繁忙，请稍后重试」。
- 超时：每模型 60s，AbortController + setTimeout，超时按网络错误处理进回退。

- [ ] **步骤 4：运行测试验证通过**

运行：`npm test -- llm`
预期：全部 PASS

- [ ] **步骤 5：Commit**

```bash
git add src/lib/llm.ts src/lib/llm.spec.ts
git diff --cached | grep -i 'sk-or-v1\|ghp_' && exit 1 || true
git commit -m "feat: llm module - OpenRouter organize with model fallback"
```

---

### 任务 2：llmToken 存储（auth store）+ 设置页「AI 整理」区块

**文件：**
- 修改：`src/stores/auth.ts`（模块级键值区，现 `TOKEN_KEY`/`OWNER_KEY`/`REPO_KEY` 旁）
- 修改：`src/stores/auth.spec.ts`
- 修改：`src/views/SettingsView.vue`
- 修改：`src/views/SettingsView.spec.ts`

- [ ] **步骤 1：编写失败的测试**

`auth.spec.ts` 追加（与现有 `setToken persists to localStorage nn.token` 测试同构）：

```ts
it('setLlmToken persists to localStorage nn.openrouter and getLlmToken reads it', ...)
it('clearLlmToken removes nn.openrouter and getLlmToken returns null', ...)
```

`SettingsView.spec.ts` 追加（沿用该文件现有 mock 方式）：

```ts
it('renders an OpenRouter key input in an AI section', ...)        // 存在 #llm-key 输入框与保存按钮
it('save calls setLlmToken with the input value', ...)             // mock setLlmToken 被以输入值调用
it('clear calls clearLlmToken', ...)                               // 点击清除按钮 → mock clearLlmToken 被调用
```

- [ ] **步骤 2：运行测试验证失败**

运行：`npm test`
预期：FAIL（`setLlmToken is not a function` / 找不到 `#llm-key`）

- [ ] **步骤 3：实现**

- `auth.ts`：新增 `const LLM_KEY = 'nn.openrouter'`，`useAuth()` 返回值追加 `setLlmToken(t: string)`、`getLlmToken(): string | null`、`clearLlmToken()`；实现与现有 `setToken`/`getToken` 同构（含 localStorage try/catch 兜底）。llmToken 不纳入 `status` 校验流程（PAT 的 validate 只管 GitHub）。
- `SettingsView.vue`：在「索引」区块前新增 `<section>`「AI 整理」：`label[for=llm-key]`「OpenRouter API Key」、`input#llm-key type=password`、按钮「保存」（调 setLlmToken，成功后按钮旁显示「已保存」）、「清除」（调 clearLlmToken）；一行说明文案：「仅保存在本机浏览器，不会上传到任何仓库或服务器。」样式沿用现有 `section`/`input[type=password]`/`button.save` 类。

- [ ] **步骤 4：运行测试验证通过**

运行：`npm test`
预期：全部 PASS（含原有 54 条不回归）

- [ ] **步骤 5：Commit**

```bash
git add src/stores/auth.ts src/stores/auth.spec.ts src/views/SettingsView.vue src/views/SettingsView.spec.ts
git diff --cached | grep -i 'sk-or-v1\|ghp_' && exit 1 || true
git commit -m "feat: store OpenRouter key locally + settings AI section"
```

---

### 任务 3：WriteView 两段式重排

**文件：**
- 修改：`src/views/WriteView.vue`
- 修改：`src/views/WriteView.spec.ts`（现有 mock 的 `useAuth` 需补 `getLlmToken: () => 'test-key'`；新增 `vi.mock('../lib/llm')`）

- [ ] **步骤 1：编写失败的测试**

`WriteView.spec.ts` 重写/追加（mount 辅助函数沿用现有 `mountWrite()`）：

```ts
it('stage 1 by default: a raw textarea and an organize button, no editor fields', ...)
// #raw textarea 存在、button.organize 存在、#title 不存在

it('organize button disabled when raw is empty or whitespace', ...)
// setValue('   ') → button.organize attributes disabled 存在；填内容后消失

it('clicking organize with no llm key shows a settings prompt', ...)
// getLlmToken mock 返回 null → 文案匹配 /设置.*OpenRouter|配置.*OpenRouter/i，organizeNote 未被调用

it('organize fills stage 2 with editable prefilled fields', ...)
// mockOrganizeNote resolves 规格中的 draft → #title 值 === draft.title、textarea 值 === draft.markdown、保存按钮出现

it('organize failure keeps raw text and shows error', ...)
// mockOrganizeNote rejects new Error('免费模型池繁忙，请稍后重试') → #raw 值不变、错误文案出现在页面

it('handwrite link jumps straight to the empty editor', ...)
// 点击「手写 Markdown」→ #title 出现且值为空、#raw 隐藏

it('save in stage 2 calls saveNote with the draft fields', ...)
// 保留现有 saveNote 断言模式：objectContaining({ title, category })

it('back button returns to stage 1 preserving raw text', ...)
```

- [ ] **步骤 2：运行测试验证失败**

运行：`npm test -- WriteView`
预期：FAIL（找不到 `#raw`/`button.organize` 等）

- [ ] **步骤 3：实现 `WriteView.vue`**

- 状态：`stage = ref<'raw' | 'edit'>('raw')`；`raw = ref('')`；现有 `title/tagsInput/category/summary/markdown/saving/error/success` 全部保留。
- 阶段一模板：`<textarea id="raw" v-model="raw" autofocus rows="12" placeholder="说点什么，或随便打一段…（可用输入法语音键）">`；`<button class="organize" :disabled="saving || !raw.trim()" @click="onOrganize">` 文案 `整理中… / ✨ 整理成笔记`；下方 `<a @click="stage='edit'">手写 Markdown</a>`；无 llm key 时显示提示行（复用现有 `.need-auth` 样式，文案指向 `/settings`）。
- `onOrganize()`：`error=null`；`saving=true`；`await organizeNote(raw.value, key)` → 把 draft 填入 `title/tagsInput（tags.join(', ')）/category/summary/markdown`，`stage='edit'`；catch → `error.value = e.message`（原文保留）；finally `saving=false`。
- 阶段二：现有 `<form class="editor">` 原样保留，包在 `v-if="stage==='edit'"` 内；`.editor-actions` 追加「重新整理」（`stage='raw'` 后保持 raw 内容，用户可再点整理）与「返回修改原文」（`stage='raw'`）两个次级按钮（沿用 `button.logout/rebuild` 的次级样式）。桌面端右侧实时预览逻辑不动。
- PAT 的 `need-auth` 现有逻辑保留（无 GitHub token 仍提示去设置）。

- [ ] **步骤 4：运行测试验证通过**

运行：`npm test`
预期：全部 PASS

- [ ] **步骤 5：Commit**

```bash
git add src/views/WriteView.vue src/views/WriteView.spec.ts
git diff --cached | grep -i 'sk-or-v1\|ghp_' && exit 1 || true
git commit -m "feat: two-stage voice-note flow in WriteView"
```

---

### 任务 4：README 同步 + 全量回归 + 冒烟

**文件：**
- 修改：`README.md`（随手记与设置相关段落）

- [ ] **步骤 1：更新 README**

内容：随手记流程改为「语音/输入原始文字 → ✨ 整理成笔记 → 确认编辑 → 保存」；设置页新增 OpenRouter API Key 说明（仅存本机 localStorage `nn.openrouter`、免费模型池可能繁忙会自动回退、key 获取地址 openrouter.ai/keys）；保留原手写 Markdown 说明。

- [ ] **步骤 2：全量回归**

运行：`npm test && npm run build`
预期：vitest 全部 PASS（原有 + 新增），vue-tsc 无类型错误，build 成功。

- [ ] **步骤 3：dev 冒烟（不用真 key）**

运行：`npm run dev`，浏览器打开随手记页：
- 空输入 → 整理按钮禁用；
- 填文字 + 错误 key（设置页填 `invalid-key`）→ 点整理出现「API Key 无效」类提示且原文保留；
- 「手写 Markdown」直达编辑器；
- 清除 key 后提示恢复。
验证完 `pkill -f vite`。真 key 的端到端验证（手机语音 → 真实入仓）留给用户在预览环境执行，不在本计划内。

- [ ] **步骤 4：Commit**

```bash
git add README.md
git commit -m "docs: README for voice-note LLM flow"
```

---

## 交付后（不在本计划任务内，需用户决定）

- push 分支 / 合并 master / GitHub Pages 发布时机。
- 用户在 OpenRouter 后台轮换已泄露于对话的 key，并在手机设置页填入新 key。
- 遗留：2026-12-26 明文贴出的 GitHub PAT 吊销重建。