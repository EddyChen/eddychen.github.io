# 个人工具站（知识库 + 随手记）实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 subagent-driven-development（推荐）或 executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 构建一个零后端的个人知识库/随手记站点：静态前端托管在 GitHub Pages，笔记以 Markdown 形式存放在私有仓库 `EddyChen/notes`，站点通过 GitHub API + 用户 PAT 读写。

**架构：** Vue 3 单页应用（hash 路由），运行时用 PAT 调 `api.github.com` 读取/提交 notes 仓库。笔记=Markdown 文件（文件夹=分类，YAML frontmatter=属性），`catalog.json`=派生索引；写入用 GitHub git database API 把 `.md` 与 `catalog.json` 原子提交进同一个 commit。无任何服务端、无外部数据库。

**技术栈：** Vue 3 + Vite + TypeScript + Vue Router（hash）+ Vitest/jsdom/@vue/test-utils；markdown-it + DOMPurify + highlight.js + js-yaml + Fuse.js；GitHub Actions（deploy-pages）部署。

**规格：** `docs/superpowers/specs/2026-12-26-personal-notes-site-design.md`（计划的论证依据来自规格，执行者两份都读）

## 全局约束

- 运行时 Node ≥ 20（本机 22.23.1），包管理用 npm。
- 依赖版本下限：vue ^3.5、vite ^6、typescript ^5、vitest ^2、@vue/test-utils ^2、jsdom ^25；markdown-it、dompurify ^3、highlight.js ^11、js-yaml ^4（+ @types/js-yaml）、fuse.js ^7。
- 路由必须用 `createWebHashHistory`（github.io 免配 404 重定向）。
- 禁止外部数据库；数据只在 `EddyChen/notes`（私有）里，形态为 Markdown + `catalog.json`。
- 禁止把构建产物提交进 git；部署走 GitHub Actions `deploy-pages`，Pages 发布源已设为 GitHub Actions（用户已配置）。
- PAT 存 localStorage（键 `nn.token`），只发往 `https://api.github.com`（HTTPS）；所有渲染的 Markdown 必须先过 DOMPurify。
- 一期范围：设置页(PAT)、首页(简介+索引+元数据搜索)、笔记阅读(渲染+TOC)、随手记(新建+原子提交)、catalog 维护。**不含配图**。
- 写入必须原子：笔记 `.md` 与 `catalog.json` 在同一个 commit（git blob→tree→commit→ref 序列）。
- 首页简介：名字「月下爲君」+ 仓库地址链接（默认指向 notes 仓库，做成可配置）；头像/一句话留占位。
- 初始分类：`dev` / `life` / `tools`（分类=文件夹）。
- commit message 用约定式：`feat:` / `fix:` / `test:` / `chore:` / `docs:`。
- 测试文件与源码同目录，命名 `*.spec.ts`；用 `npx vitest run <路径>` 跑单个文件。

## 审查重点（Review Focus）

规格隐含、但没有单一任务天然覆盖、最可能伤到使用者的五类输入/失败模式（每条都要在负责的任务里加钉住它的测试）：

1. **PAT 无效/过期**：用户填了错误或过期的 token。期望：站点明确显示"无效"并提示重填，而不是崩溃或静默无数据。→ 任务 4（`validate()` 对 401 返回 invalid）+ 任务 5（auth store 置 `invalid` 态）+ 任务 8（设置页显示错误）。
2. **notes 仓库为空 / `catalog.json` 缺失**：首次使用、仓库还没内容。期望：站点显示空状态、不崩；第一次写入时自动创建 `catalog.json`。→ 任务 7（`loadCatalog()` 对 null 返回 `[]`）+ 任务 4（`writeNote()` 能创建缺失的 catalog）。
3. **GitHub 速率限制（403 rate limit）**：短时间大量请求被限。期望：给出可理解的错误与"稍后再试"，不无限重试、不卡死。→ 任务 4（客户端对 403 `rate_limit` 抛类型化错误）。
4. **笔记内容含恶意 HTML/脚本（XSS）**：笔记里写了 `<script>`、`onerror`、`javascript:`。期望：渲染时被 DOMPurify 清除，绝不执行。→ 任务 3（`renderMarkdown` 消毒断言）。
5. **带外修改导致 catalog 陈旧**：用户直接在 GitHub 网页/电脑改了笔记，`catalog.json` 与真实文件不一致。期望：「重建索引」能重新扫描并纠正，或至少不展示错误数据。→ 任务 7（`rebuild()` 重扫 tree 并解析 frontmatter 生成正确 catalog）。

---

## 文件结构

站点仓库 `EddyChen/eddychen.github.io`（公开）新增：

```text
index.html                      # Vite 入口
package.json                    # 依赖与脚本（dev/build/test/deploy）
vite.config.ts                  # Vue 插件 + Vitest 配置（jsdom、include src/**/*.spec.ts）
tsconfig.json / tsconfig.node.json
.github/workflows/deploy.yml    # push→构建→deploy-pages
scripts/seed-notes.mjs          # 一次性初始化 notes 仓库（catalog.json + 示例笔记）
README.md
src/
  main.ts                       # 创建 app、挂 router
  App.vue                       # 根组件（<router-view> + 顶栏）
  router.ts                     # hash 路由：/ /notes /note/:path /write /settings
  types.ts                      # Frontmatter / CatalogEntry / Note / TreeEntry
  lib/
    frontmatter.ts              # parseFrontmatter(raw) → { frontmatter, content }
    markdown.ts                 # renderMarkdown(md)、extractToc(md)
    search.ts                   # searchNotes(catalog, query)（Fuse.js）
  api/
    github.ts                   # createGithubClient → validate/getTree/getFile/getCatalog/writeNote
  stores/
    auth.ts                     # useAuth：token 存取 + 校验状态
    notes.ts                    # useNotes：catalog 加载/过滤/重建 + getNote + 写入
  views/
    HomeView.vue                # 简介 + 最近/分类索引 + 搜索框
    NotesView.vue               # 按分类/标签筛选的列表
    NoteView.vue                # 渲染 Markdown + TOC
    WriteView.vue               # 编辑器 + 实时预览 + 提交
    SettingsView.vue            # PAT 输入/校验/登出 + 仓库配置
  components/
    NoteCard.vue                # 单条笔记卡片（标题/日期/分类/摘要）
    SearchBox.vue               # 搜索输入
    MarkdownViewer.vue          # 消毒后 HTML 渲染容器
    TableOfContents.vue         # 由 TOC 数据生成锚点目录
测试与源码同目录：`src/**/*.spec.ts`
```

notes 私有仓库 `EddyChen/notes` 由种子脚本/站点写入建立：`catalog.json`、`dev/`、`life/`、`tools/`、示例笔记。

---

### 任务 1：脚手架（Vite + Vue 3 + TS + Vitest + Router + 占位视图）

**文件：**
- 创建：`package.json`、`vite.config.ts`、`tsconfig.json`、`tsconfig.node.json`、`index.html`、`src/main.ts`、`src/App.vue`、`src/router.ts`、`src/views/{Home,Notes,Note,Write,Settings}View.vue`（占位）、`src/types.ts`（空壳）、`src/App.spec.ts`
- 测试：`src/App.spec.ts`

- [ ] **步骤 1：编写失败的测试**（验证 app 能挂载、5 条路由存在）

```ts
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import App from './App.vue'
import router from './router'

describe('app shell', () => {
  it('mounts without error and renders a router-view', () => {
    const wrapper = mount(App, { global: { plugins: [router] } })
    expect(wrapper.find('.app-shell').exists()).toBe(true)
  })
  it('registers the five phase-1 routes', () => {
    const paths = router.getRoutes().map(r => r.path)
    expect(paths).toEqual(expect.arrayContaining(['/', '/notes', '/note/:path', '/write', '/settings']))
  })
})
```

- [ ] **步骤 2：运行测试验证失败**

运行：`npx vitest run src/App.spec.ts`
预期：FAIL（模块/组件尚未创建）。

- [ ] **步骤 3：搭建脚手架**

`package.json` scripts：`dev`=`vite`、`build`=`vue-tsc -b && vite build`、`test`=`vitest run`、`preview`=`vite preview`。`vite.config.ts` 设 `plugins:[vue()]` 与 `test:{ environment:'jsdom', globals:true, include:['src/**/*.spec.ts'] }`。`router.ts` 用 `createWebHashHistory` + 5 条路由指向占位视图。`App.vue` 根元素带 `class="app-shell"`，内含 `<router-view>`。安装依赖（见全局约束版本下限）。

- [ ] **步骤 4：运行测试验证通过**

运行：`npx vitest run src/App.spec.ts`
预期：PASS（2 个测试）。

- [ ] **步骤 5：Commit**

```bash
git add package.json package-lock.json vite.config.ts tsconfig.json tsconfig.node.json index.html src/
git commit -m "chore: scaffold vue3 + vite + ts + vitest app shell with hash router"
```

---

### 任务 2：类型 + frontmatter 解析

**文件：**
- 修改：`src/types.ts`
- 创建：`src/lib/frontmatter.ts`、`src/lib/frontmatter.spec.ts`

- [ ] **步骤 1：编写失败的测试**

```ts
import { describe, it, expect } from 'vitest'
import { parseFrontmatter } from './frontmatter'

describe('parseFrontmatter', () => {
  it('parses a complete block and strips it from content', () => {
    const raw = '---\ntitle: Hello\ndate: 2026-12-26\ntags: [dev, vue]\nsummary: A note\n---\n\nBody text.'
    const { frontmatter, content } = parseFrontmatter(raw)
    expect(frontmatter).toEqual({ title: 'Hello', date: '2026-12-26', tags: ['dev', 'vue'], summary: 'A note' })
    expect(content).toBe('\n\nBody text.')
  })
  it('returns empty frontmatter and full content when block absent', () => {
    const { frontmatter, content } = parseFrontmatter('# Heading\n\nBody')
    expect(frontmatter).toEqual({ title: '', date: '', tags: [], summary: '' })
    expect(content).toBe('# Heading\n\nBody')
  })
  it('tolerates malformed yaml without throwing', () => {
    expect(() => parseFrontmatter('---\ntitle: : :\n---\nbody')).not.toThrow()
  })
})
```

- [ ] **步骤 2：运行测试验证失败**

运行：`npx vitest run src/lib/frontmatter.spec.ts`
预期：FAIL（`frontmatter.ts` 不存在）。

- [ ] **步骤 3：实现**

`src/types.ts` 定义：`Frontmatter { title:string; date:string; tags:string[]; summary:string }`、`CatalogEntry extends Frontmatter { category:string; path:string }`、`Note extends CatalogEntry { content:string; raw:string }`、`TreeEntry { path:string; type:'blob'|'tree'; sha:string }`。
`src/lib/frontmatter.ts` 导出 `parseFrontmatter(raw: string): { frontmatter: Frontmatter; content: string }`：用正则定位首个 `---` 到下一个 `---` 的块，`js-yaml` 解析；缺字段补默认（`title/date/summary` 为 `''`、`tags` 为 `[]`）；解析失败返回默认值不抛错；`content` 为去掉块后的剩余文本。`category` 不由解析器产生（由 notes store 从路径推导）。

- [ ] **步骤 4：运行测试验证通过**

运行：`npx vitest run src/lib/frontmatter.spec.ts`
预期：PASS（3 个测试）。

- [ ] **步骤 5：Commit**

```bash
git add src/types.ts src/lib/frontmatter.ts src/lib/frontmatter.spec.ts
git commit -m "feat: parse yaml frontmatter into typed note metadata"
```

---

### 任务 3：Markdown 渲染 + 消毒 + TOC

**文件：**
- 创建：`src/lib/markdown.ts`、`src/lib/markdown.spec.ts`

- [ ] **步骤 1：编写失败的测试**

```ts
import { describe, it, expect } from 'vitest'
import { renderMarkdown, extractToc } from './markdown'

describe('renderMarkdown', () => {
  it('renders headings, code and links', () => {
    const html = renderMarkdown('# Title\n\nSome `code`.\n\n[link](https://example.com)')
    expect(html).toContain('<h1')
    expect(html).toContain('Title')
    expect(html).toContain('href="https://example.com"')
  })
  it('strips script tags and inline event handlers', () => {
    const html = renderMarkdown('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('onerror')
  })
  it('neutralizes javascript: urls', () => {
    expect(renderMarkdown('[x](javascript:alert(1))')).not.toContain('javascript:')
  })
})

describe('extractToc', () => {
  it('lists h2/h3 headings with slugs in order', () => {
    const toc = extractToc('## A\n\n### B\n\n## C')
    expect(toc.map(t => t.text)).toEqual(['A', 'B', 'C'])
    expect(toc[0]).toMatchObject({ depth: 2, slug: 'a' })
  })
})
```

- [ ] **步骤 2：运行测试验证失败**

运行：`npx vitest run src/lib/markdown.spec.ts`
预期：FAIL。

- [ ] **步骤 3：实现**

`src/lib/markdown.ts` 导出：
- `renderMarkdown(md: string): string`：markdown-it（`html:true` 以允许笔记内 HTML，但**输出必须经 `DOMPurify.sanitize`**）+ highlight.js 代码高亮；返回消毒后的 HTML。
- `extractToc(md: string): { depth:number; text:string; slug:string }[]`：扫描 `##`/`###` 标题，slug 规则与 markdown-it-anchor 一致（小写、空格转 `-`、去标点），供 TOC 锚点跳转。
实现要点：markdown-it 用 `anchor` 插件给标题加 id，`extractToc` 复用同一 slug 逻辑，保证渲染与目录锚点对应。

- [ ] **步骤 4：运行测试验证通过**

运行：`npx vitest run src/lib/markdown.spec.ts`
预期：PASS（4 个测试）。

- [ ] **步骤 5：Commit**

```bash
git add src/lib/markdown.ts src/lib/markdown.spec.ts
git commit -m "feat: render sanitized markdown with highlight.js and toc extraction"
```

---

### 任务 4：GitHub API 客户端（校验 + 读 + 原子写）

**文件：**
- 创建：`src/api/github.ts`、`src/api/github.read.spec.ts`、`src/api/github.write.spec.ts`

- [ ] **步骤 1：编写失败的测试**（mock `fetch`；用 `vi.stubGlobal('fetch', fn)`）

```ts
// github.read.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createGithubClient } from './github'

const fetchMock = vi.fn()
beforeEach(() => { vi.stubGlobal('fetch', fetchMock); fetchMock.mockReset() })
const json = (body: any, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('validate', () => {
  it('GETs /user with bearer token and reports ok+login', async () => {
    fetchMock.mockResolvedValueOnce(json({ login: 'EddyChen' }))
    const res = await createGithubClient({ token: 't', owner: 'EddyChen', repo: 'notes' }).validate()
    expect(res).toEqual({ ok: true, login: 'EddyChen' })
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.github.com/user')
  })
  it('reports invalid on 401', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 401))
    const res = await createGithubClient({ token: 't', owner: 'EddyChen', repo: 'notes' }).validate()
    expect(res.ok).toBe(false)
  })
  it('throws a typed rate-limit error on 403 rate limit', async () => {
    fetchMock.mockResolvedValueOnce(json({ message: 'API rate limit exceeded' }, 403))
    await expect(createGithubClient({ token: 't', owner: 'EddyChen', repo: 'notes' }).validate())
      .rejects.toThrow(/rate limit/i)
  })
})

describe('read', () => {
  it('getCatalog decodes catalog.json; returns null on 404', async () => {
    const entries = [{ title: 'Hello', date: '2026-12-26', tags: ['dev'], summary: '', category: 'dev', path: 'dev/hello.md' }]
    fetchMock.mockResolvedValueOnce(json({ content: Buffer.from(JSON.stringify(entries)).toString('base64'), encoding: 'base64' }))
    expect(await createGithubClient({ token: 't', owner: 'EddyChen', repo: 'notes' }).getCatalog()).toEqual(entries)
    fetchMock.mockResolvedValueOnce(json({}, 404))
    expect(await createGithubClient({ token: 't', owner: 'EddyChen', repo: 'notes' }).getCatalog()).toBeNull()
  })
  it('getFile base64-decodes utf-8 content', async () => {
    fetchMock.mockResolvedValueOnce(json({ content: Buffer.from('# hi').toString('base64') }))
    expect(await createGithubClient({ token: 't', owner: 'EddyChen', repo: 'notes' }).getFile('dev/hi.md')).toBe('# hi')
  })
})
```

```ts
// github.write.spec.ts
it('writeNote creates note+blobs, tree, commit, updates ref — one commit', async () => {
  const client = createGithubClient({ token: 't', owner: 'EddyChen', repo: 'notes' })
  fetchMock
    .mockResolvedValueOnce(json({ object: { sha: 'refcommit' } }))          // GET ref heads/main
    .mockResolvedValueOnce(json({ object: { sha: 'basecommit' } }))         // GET commit basecommit → tree sha
    .mockResolvedValueOnce(json({ content: 'blobNote' }))                   // POST blob (note)
    .mockResolvedValueOnce(json({ content: 'blobCatalog' }))                // POST blob (catalog.json)
    .mockResolvedValueOnce(json({ sha: 'newtree' }))                        // POST tree
    .mockResolvedValueOnce(json({ sha: 'newcommit' }))                      // POST commits
    .mockResolvedValueOnce(json({ object: { sha: 'newcommit' } }))          // PATCH ref
  await client.writeNote({ path: 'dev/hello.md', raw: '---\ntitle: Hello\n---\nbody', catalog: [] })
  const methods = fetchMock.mock.calls.map(c => `${c[1]?.method || 'GET'} ${c[0]}`)
  expect(methods.some(m => m.includes('git/blobs'))).toBe(true)
  expect(methods.some(m => m.startsWith('PATCH') && m.includes('git/refs/heads/main'))).toBe(true)
})
it('writeNote refetches base sha once on 409/422 conflict then succeeds', async () => { /* mock 422 then retry sequence; expect final PATCH called */ })
```

- [ ] **步骤 2：运行测试验证失败**

运行：`npx vitest run src/api/github.read.spec.ts src/api/github.write.spec.ts`
预期：FAIL。

- [ ] **步骤 3：实现**

`src/api/github.ts` 导出 `createGithubClient(opts:{token:string;owner:string;repo:string}): GithubClient`，`GithubClient` 接口：
- `validate(): Promise<{ok:boolean; login?:string}>` — `GET /user`；401→`{ok:false}`；403 且 message 含 rate limit→抛 `RateLimitError`；其余错误抛 `GithubError`。
- `getTree(): Promise<TreeEntry[]>` — `GET /repos/{o}/{r}/git/trees/{branch}?recursive=1`，取 `tree` 中 `type==='blob'`。
- `getFile(path): Promise<string>` — `GET /repos/{o}/{r}/contents/{path}`，base64 解码为 utf-8。
- `getCatalog(): Promise<CatalogEntry[]|null>` — `getFile('catalog.json')` 后 `JSON.parse`；404→`null`。
- `writeNote(input:{path:string; raw:string; catalog:CatalogEntry[]}): Promise<void>` — **原子序列**（分支固定 `main`）：
  1. `GET /git/ref/heads/main` → 当前 commit sha；
  2. `GET /git/commits/{sha}` → base tree sha；
  3. `POST /git/blobs`（note，content=base64(raw)，encoding=base64）；
  4. `POST /git/blobs`（catalog.json，base64(JSON.stringify(catalog))）；
  5. `POST /git/trees`，`base_tree`=base tree sha，`tree`=[{path:input.path,mode:'100644',type:'blob',sha:noteBlob},{path:'catalog.json',...,sha:catalogBlob}]；
  6. `POST /git/commits`，`tree`=new tree，`parents`=[当前 commit sha]，message=`chore(notes): update {path}`；
  7. `PATCH /git/refs/heads/main`，`sha`=new commit。
  冲突处理：第 1/2/7 步若 409/422，重新拉取 base sha 重试**一次**，仍失败抛 `ConflictError`。所有请求带 `Authorization: Bearer {token}`、`Accept: application/vnd.github+json`。错误类 `GithubError`/`RateLimitError`/`ConflictError` 从本模块导出。

- [ ] **步骤 4：运行测试验证通过**

运行：`npx vitest run src/api/`
预期：PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/api/
git commit -m "feat: github api client with pat auth, reads and atomic note+catalog writes"
```

---

### 任务 5：auth store（PAT 管理）

**文件：**
- 创建：`src/stores/auth.ts`、`src/stores/auth.spec.ts`

- [ ] **步骤 1：编写失败的测试**（mock `createGithubClient`）

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
vi.mock('../api/github', () => ({ createGithubClient: vi.fn(() => ({ validate: vi.fn() })), GithubError: class extends Error {} }))
import { useAuth } from './auth'
import { createGithubClient } from '../api/github'

beforeEach(() => { localStorage.clear(); vi.clearAllMocks() })

describe('useAuth', () => {
  it('setToken persists to localStorage nn.token and getToken reads it', () => {
    const { setToken, getToken } = useAuth()
    setToken('abc'); expect(getToken()).toBe('abc'); expect(localStorage.getItem('nn.token')).toBe('abc')
  })
  it('validate sets status valid when client.validate ok', async () => {
    vi.mocked(createGithubClient).mockReturnValue({ validate: vi.fn().mockResolvedValue({ ok: true, login: 'EddyChen' }) } as any)
    const { setToken, validate, status } = useAuth(); setToken('abc')
    await validate(); expect(status.value).toBe('valid')
  })
  it('logout clears token and resets status', () => {
    const { setToken, logout, getToken, status } = useAuth(); setToken('abc'); logout()
    expect(getToken()).toBeNull(); expect(status.value).toBe('unset')
  })
})
```

- [ ] **步骤 2：运行测试验证失败** — 运行：`npx vitest run src/stores/auth.spec.ts`，预期 FAIL。

- [ ] **步骤 3：实现**

`src/stores/auth.ts` 导出 `useAuth()`（组合式、模块级单例状态）：`token: Ref<string|null>`、`status: Ref<'unset'|'validating'|'valid'|'invalid'>`、`setToken(t)`（写 `localStorage['nn.token']` + 更新 token）、`getToken()`（初始化时从 localStorage 读）、`validate(): Promise<boolean>`（用 token 建 client 调 `validate()`，置 `valid`/`invalid`，`RateLimitError`/网络错误也归为 `invalid` 并带上 message）、`logout()`（清 localStorage + 重置）。`owner`/`repo` 从配置读（默认 `EddyChen`/`notes`，存 `localStorage['nn.repo']`）。

- [ ] **步骤 4：运行测试验证通过** — 运行：`npx vitest run src/stores/auth.spec.ts`，预期 PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/stores/auth.ts src/stores/auth.spec.ts
git commit -m "feat: auth store for pat persistence and validation state"
```

---

### 任务 6：notes store（catalog 加载/过滤/重建 + 读取 + 写入）

**文件：**
- 创建：`src/stores/notes.ts`、`src/stores/notes.spec.ts`

- [ ] **步骤 1：编写失败的测试**（mock `createGithubClient` + `parseFrontmatter` 可用真实实现）

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
vi.mock('../api/github', () => ({ createGithubClient: vi.fn(), GithubError: class extends Error {}, RateLimitError: class extends Error {}, ConflictError: class extends Error {} }))
vi.mock('../stores/auth', () => ({ useAuth: () => ({ getToken: () => 't', status: { value: 'valid' } }) }))
import { createGithubClient } from '../api/github'
import { useNotes } from './notes'

const client = { getCatalog: vi.fn(), getTree: vi.fn(), getFile: vi.fn(), writeNote: vi.fn() }
beforeEach(() => { vi.clearAllMocks(); vi.mocked(createGithubClient).mockReturnValue(client as any) })

describe('useNotes', () => {
  it('loadCatalog returns entries; empty list + no crash when catalog.json missing (null)', async () => {
    client.getCatalog.mockResolvedValueOnce(null)
    const { loadCatalog, catalog } = useNotes(); await loadCatalog()
    expect(catalog.value).toEqual([])
  })
  it('byCategory/byTag/recent filter correctly', async () => {
    client.getCatalog.mockResolvedValue([
      { title: 'A', date: '2026-12-26', tags: ['dev'], summary: '', category: 'dev', path: 'dev/a.md' },
      { title: 'B', date: '2026-12-25', tags: ['life'], summary: '', category: 'life', path: 'life/b.md' },
    ] as any)
    const { loadCatalog, byCategory, byTag, recent } = useNotes(); await loadCatalog()
    expect(byCategory('dev').map(e => e.title)).toEqual(['A'])
    expect(byTag('life').map(e => e.title)).toEqual(['B'])
    expect(recent(1).map(e => e.title)).toEqual(['A'])
  })
  it('rebuild scans tree, parses each .md, derives category from path, writes catalog', async () => {
    client.getTree.mockResolvedValue([{ path: 'dev/x.md', type: 'blob', sha: 's' }] as any)
    client.getFile.mockResolvedValue('---\ntitle: X\ndate: 2026-12-26\ntags: []\nsummary: s\n---\nbody')
    client.writeNote.mockResolvedValue(undefined)
    const { rebuild, catalog } = useNotes(); await rebuild()
    expect(catalog.value[0]).toMatchObject({ title: 'X', category: 'dev', path: 'dev/x.md' })
    expect(client.writeNote).toHaveBeenCalled()
  })
  it('getNote returns content + frontmatter', async () => {
    client.getFile.mockResolvedValue('---\ntitle: X\n---\nbody')
    const { getNote } = useNotes()
    const note = await getNote('dev/x.md')
    expect(note.frontmatter.title).toBe('X'); expect(note.content).toContain('body')
  })
})
```

- [ ] **步骤 2：运行测试验证失败** — 运行：`npx vitest run src/stores/notes.spec.ts`，预期 FAIL。

- [ ] **步骤 3：实现**

`src/stores/notes.ts` 导出 `useNotes()`：`catalog: Ref<CatalogEntry[]>`、`loading`、`error`、`loadCatalog()`（`getCatalog()`；null→`[]`；成功则缓存到 `localStorage['nn.catalog']` 以离线可用）、`byCategory(c)`、`byTag(t)`、`recent(n)`（按 date 降序）、`rebuild()`（`getTree()` 过滤 `.md`（排除 `catalog.json`），逐篇 `getFile`+`parseFrontmatter`，`category`=路径首段，组装 `CatalogEntry[]` 后调 `writeNote` 写回 `catalog.json`）、`getNote(path)`（`getFile`+`parseFrontmatter`→`Note`，`category` 从路径推导）、`saveNote({title,tags,category,summary,markdown})`（生成 `path=<category>/<date>-<slug>.md`、拼 frontmatter、读现有 catalog 合并后调 `client.writeNote` 原子提交，再更新本地 catalog）。client 由 `useAuth().getToken()` + owner/repo 构造。

- [ ] **步骤 4：运行测试验证通过** — 运行：`npx vitest run src/stores/notes.spec.ts`，预期 PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/stores/notes.ts src/stores/notes.spec.ts
git commit -m "feat: notes store for catalog load/filter/rebuild and atomic note save"
```

---

### 任务 7：搜索（Fuse.js 元数据检索）

**文件：**
- 创建：`src/lib/search.ts`、`src/lib/search.spec.ts`

- [ ] **步骤 1：编写失败的测试**

```ts
import { describe, it, expect } from 'vitest'
import { searchNotes } from './search'
const catalog = [
  { title: 'Vue Router notes', date: '2026-12-26', tags: ['vue'], summary: 'hash routing', category: 'dev', path: 'dev/a.md' },
  { title: 'Coffee brewing', date: '2026-12-20', tags: ['life'], summary: 'v60 method', category: 'life', path: 'life/b.md' },
] as any
describe('searchNotes', () => {
  it('matches by title', () => expect(searchNotes(catalog, 'router').map(e => e.title)).toEqual(['Vue Router notes']))
  it('matches by tag', () => expect(searchNotes(catalog, 'life').map(e => e.title)).toEqual(['Coffee brewing']))
  it('matches by summary', () => expect(searchNotes(catalog, 'v60').map(e => e.title)).toEqual(['Coffee brewing']))
  it('empty query returns all entries', () => expect(searchNotes(catalog, '')).toHaveLength(2))
})
```

- [ ] **步骤 2：运行测试验证失败** — 运行：`npx vitest run src/lib/search.spec.ts`，预期 FAIL。

- [ ] **步骤 3：实现**

`src/lib/search.ts` 导出 `searchNotes(catalog: CatalogEntry[], query: string): CatalogEntry[]`：空/纯空白 query→返回原数组；否则 `new Fuse(catalog, { keys:['title','tags','summary'], threshold:0.3, ignoreLocation:true })` 搜索并按分数排序返回。一期只搜元数据（不拉全文）；全文搜索为二期扩展点（在 `searchNotes` 留可选 `bodies` 参数的注释说明，不实现）。

- [ ] **步骤 4：运行测试验证通过** — 运行：`npx vitest run src/lib/search.spec.ts`，预期 PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/lib/search.ts src/lib/search.spec.ts
git commit -m "feat: client-side metadata search over catalog with fuse.js"
```

---

### 任务 8：设置页（PAT 输入/校验/登出）

**文件：**
- 创建：`src/views/SettingsView.vue`、`src/views/SettingsView.spec.ts`

- [ ] **步骤 1：编写失败的测试**（mount + mock stores）

```ts
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
vi.mock('../stores/auth', () => ({ useAuth: () => ({ token: { value: null }, status: { value: 'unset' }, setToken: vi.fn(), validate: vi.fn().mockResolvedValue(false), logout: vi.fn() }) }))
import SettingsView from './SettingsView.vue'
import { useAuth } from '../stores/auth'

describe('SettingsView', () => {
  it('renders a token input and a save button', () => {
    const w = mount(SettingsView); expect(w.find('input[type="password"], input#token').exists()).toBe(true)
  })
  it('calls setToken then validate on save', async () => {
    const auth = useAuth(); const w = mount(SettingsView)
    await w.find('input').setValue('ghp_test'); await w.find('button.save').trigger('click')
    expect(auth.setToken).toHaveBeenCalledWith('ghp_test'); expect(auth.validate).toHaveBeenCalled()
  })
  it('shows an error hint when status is invalid', async () => {
    const w = mount(SettingsView); /* set status invalid via mock */ expect(w.html()).toMatch(/无效|invalid|失败/i)
  })
})
```

- [ ] **步骤 2：运行测试验证失败** — 运行：`npx vitest run src/views/SettingsView.spec.ts`，预期 FAIL。

- [ ] **步骤 3：实现**

`SettingsView.vue`：token 输入框（`type="password"`，class `save` 的保存按钮）、保存→`setToken`+`validate`、按 `status` 显示"未设置/校验中/有效（显示 login）/无效"提示；无效时给"请检查 token 是否过期、是否只对 notes 仓库授 Contents:Read/Write"的指引（覆盖审查重点 1）。另含 owner/repo 配置项（默认 `EddyChen`/`notes`）与登出按钮。

- [ ] **步骤 4：运行测试验证通过** — 运行：`npx vitest run src/views/SettingsView.spec.ts`，预期 PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/views/SettingsView.vue src/views/SettingsView.spec.ts
git commit -m "feat: settings view for pat entry, validation feedback and logout"
```

---

### 任务 9：首页（简介 + 索引 + 搜索框）

**文件：**
- 创建：`src/views/HomeView.vue`、`src/components/NoteCard.vue`、`src/components/SearchBox.vue`、`src/views/HomeView.spec.ts`

- [ ] **步骤 1：编写失败的测试**（mount + mock notes/search）

```ts
it('renders the intro name 月下爲君 and a repo link', () => {
  const w = mount(HomeView); expect(w.text()).toContain('月下爲君'); expect(w.find('a[href]').exists()).toBe(true)
})
it('shows recent notes as cards and an empty state when catalog empty', async () => { /* mock recent()→[] ; expect empty-state text */ })
it('search box filters cards via searchNotes', async () => { /* type query; expect filtered NoteCard titles */ })
```

- [ ] **步骤 2：运行测试验证失败** — 运行：`npx vitest run src/views/HomeView.spec.ts`，预期 FAIL。

- [ ] **步骤 3：实现**

`HomeView.vue`：顶部简介卡（名字「月下爲君」+ 一句话占位 + 头像占位 + 仓库地址链接，链接目标读配置默认 `https://github.com/EddyChen/notes`）；索引区=最近笔记（`recent(5)`，用 `NoteCard`）+ 分类入口（dev/life/tools）+ `SearchBox`（输入即调 `searchNotes` 实时过滤展示）。catalog 为空时显示空状态文案（覆盖审查重点 2）。`NoteCard.vue` 显示标题/日期/分类/摘要，点击跳 `/note/:path`。

- [ ] **步骤 4：运行测试验证通过** — 运行：`npx vitest run src/views/HomeView.spec.ts`，预期 PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/views/HomeView.vue src/components/NoteCard.vue src/components/SearchBox.vue src/views/HomeView.spec.ts
git commit -m "feat: home view with profile intro, recent index and live search"
```

---

### 任务 10：笔记列表 + 阅读页（筛选 + 渲染 + TOC）

**文件：**
- 创建：`src/views/NotesView.vue`、`src/views/NoteView.vue`、`src/components/MarkdownViewer.vue`、`src/components/TableOfContents.vue`、对应 `*.spec.ts`

- [ ] **步骤 1：编写失败的测试**

```ts
// NotesView：按分类/标签筛选出对应卡片；无匹配显示空状态。
// NoteView：用 renderMarkdown 渲染 getNote 内容且 HTML 不含 <script>（消毒）；TableOfContents 列出 extractToc 的标题并可点击锚点；笔记不存在显示"未找到"。
```

- [ ] **步骤 2：运行测试验证失败** — 运行：`npx vitest run src/views/NotesView.spec.ts src/views/NoteView.spec.ts`，预期 FAIL。

- [ ] **步骤 3：实现**

`NotesView.vue`：读路由 query（`?category=`/`?tag=`）调 `byCategory`/`byTag` 渲染 `NoteCard` 列表。`NoteView.vue`：按路由 `:path` 调 `getNote`，`MarkdownViewer` 用 `renderMarkdown`（已消毒）渲染 `v-html`，`TableOfContents` 用 `extractToc` 生成侧边锚点目录；未登录/笔记缺失给明确提示。`MarkdownViewer.vue`/`TableOfContents.vue` 为纯展示组件。

- [ ] **步骤 4：运行测试验证通过** — 运行上述两个 spec，预期 PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/views/NotesView.vue src/views/NoteView.vue src/components/MarkdownViewer.vue src/components/TableOfContents.vue src/views/*.spec.ts
git commit -m "feat: notes list filtering and note reader with sanitized markdown and toc"
```

---

### 任务 11：随手记（编辑器 + 实时预览 + 原子提交）

**文件：**
- 创建：`src/views/WriteView.vue`、`src/views/WriteView.spec.ts`

- [ ] **步骤 1：编写失败的测试**（mock notes.saveNote）

```ts
it('has title/tags/category/summary/markdown inputs and a live preview', () => { /* expect inputs + preview container */ })
it('on save builds frontmatter and calls saveNote with category and markdown', async () => {
  const notes = useNotes(); await w.find('input#title').setValue('T'); await w.find('button.save').trigger('click')
  expect(notes.saveNote).toHaveBeenCalledWith(expect.objectContaining({ title: 'T' }))
})
it('shows success message after save and error message on failure', async () => { /* saveNote resolves→success; rejects→error hint */ })
```

- [ ] **步骤 2：运行测试验证失败** — 运行：`npx vitest run src/views/WriteView.spec.ts`，预期 FAIL。

- [ ] **步骤 3：实现**

`WriteView.vue`：表单（标题、标签、分类下拉 dev/life/tools、摘要、Markdown 正文）+ 右侧实时预览（`renderMarkdown`，防抖）。保存→组装 `{title,tags,category,summary,markdown}` 调 `notes.saveNote`（内部拼 frontmatter、生成 `path`、原子提交 `.md`+`catalog.json`）；成功提示并跳阅读页，失败显示错误（含速率限制/冲突提示，覆盖审查重点 3）。未登录时引导先去设置页。

- [ ] **步骤 4：运行测试验证通过** — 运行：`npx vitest run src/views/WriteView.spec.ts`，预期 PASS。

- [ ] **步骤 5：Commit**

```bash
git add src/views/WriteView.vue src/views/WriteView.spec.ts
git commit -m "feat: write view with live preview and atomic note commit"
```

---

### 任务 12：部署 workflow + notes 种子脚本 + README（集成）

**文件：**
- 创建：`.github/workflows/deploy.yml`、`scripts/seed-notes.mjs`、`README.md`

- [ ] **步骤 1：编写 GitHub Actions 部署 workflow**

`.github/workflows/deploy.yml`：`on: push: branches:[main]` + `workflow_dispatch`；`permissions: { contents: read, pages: write, id-token: write }`；`concurrency` 防并发部署；job：checkout → setup-node 22 + `npm ci` → `npm run build` → `configure-pages` → `upload-pages-artifact: path: dist` → `deploy-pages`。标准 `actions/deploy-pages` 模板。

- [ ] **步骤 2：编写 notes 种子脚本**

`scripts/seed-notes.mjs`（Node ESM，用 `fetch`，token 从环境变量 `GITHUB_TOKEN` 读，owner/repo 默认 `EddyChen/notes`）：若 `catalog.json` 不存在（404），则原子创建 `catalog.json`（`[]`）+ 一篇示例笔记 `dev/hello-world.md`（含完整 frontmatter）并把该条目写入 catalog。复用任务 4 的 git blob→tree→commit→ref 序列（脚本内独立实现一份精简版，避免引 Vue 依赖）。打印结果。

- [ ] **步骤 3：编写 README**

`README.md`：项目简介、本地开发（`npm i && npm run dev`）、测试（`npm test`）、构建（`npm run build`）、部署说明（push 到 main 由 Actions 自动部署，Pages 源需为 GitHub Actions）、如何获取并填写 PAT（只对 notes 仓库授 Contents:Read/Write）、notes 仓库结构（分类/frontmatter/catalog.json）、首次初始化（`GITHUB_TOKEN=xxx node scripts/seed-notes.mjs`）。

- [ ] **步骤 4：验证集成**

运行：`npm run build`
预期：构建成功产出 `dist/`，无 TS 错误。
（可选，需用户 PAT）运行种子脚本对真实 notes 仓库初始化，确认 `catalog.json` 与示例笔记出现、站点首页能读到。

- [ ] **步骤 5：Commit**

```bash
git add .github/workflows/deploy.yml scripts/seed-notes.mjs README.md
git commit -m "chore: add pages deploy workflow, notes seed script and readme"
```

---

## 自检记录

1. **规格覆盖度**：设置页(PAT)→任务 8；首页(简介+索引+搜索)→任务 9；笔记阅读(渲染+TOC)→任务 10；随手记(新建+原子提交)→任务 11；catalog 维护/重建→任务 6；Git 当数据库/原子写→任务 4+6；搜索一期元数据→任务 7；部署走 Actions→任务 12；notes 仓库初始化→任务 12 种子脚本；首页素材「月下爲君」+仓库链接→任务 9；初始分类 dev/life/tools→任务 6/11。规格各节均有任务对应，无遗漏。
2. **步骤扫描**：各步骤均给出确切文件、测试名+断言、实现签名与关键取值；原子写序列（任务 4）与 frontmatter 解析（任务 2）属签名/测试决定不了的算法，给了明确做法；未写多余函数体。
3. **类型一致性**：`Frontmatter`/`CatalogEntry`/`Note`/`TreeEntry` 在任务 2 定义，任务 4/6/7/9/10/11 沿用同名同字段；`GithubClient` 接口（任务 4）被任务 5/6 的 mock 与调用一致引用；`parseFrontmatter` 返回 `{frontmatter, content}` 在任务 2/6/10 一致。
4. **审查重点**：5 类失败模式均已在对应任务加测试（PAT 无效→4/5/8；空仓库→4/6/7；速率限制→4/11；XSS→3/10；catalog 陈旧→6）。
5. **比例**：计划以测试名+断言+签名+取值为主，未整段抄写实现代码；长度与"一个完整前端项目"的规格相称。