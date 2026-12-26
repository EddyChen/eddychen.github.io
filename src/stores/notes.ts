import { ref, type Ref } from 'vue'
import { createGithubClient } from '../api/github'
import { useAuth } from './auth'
import { parseFrontmatter } from '../lib/frontmatter'
import { slugify } from '../lib/markdown'
import type { CatalogEntry, Note } from '../types'

const CATALOG_CACHE_KEY = 'nn.catalog'

// 模块级单例状态：所有 useNotes() 调用共享。
const catalog: Ref<CatalogEntry[]> = ref<CatalogEntry[]>([])
const loading = ref(false)
const error: Ref<string | null> = ref(null)

function client() {
  const auth = useAuth()
  return createGithubClient({ token: auth.getToken() ?? '', owner: auth.getOwner(), repo: auth.getRepo() })
}

function cacheCatalog(entries: CatalogEntry[]): void {
  try {
    localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(entries))
  } catch {
    /* ignore */
  }
}

function readCache(): CatalogEntry[] | null {
  try {
    const raw = localStorage.getItem(CATALOG_CACHE_KEY)
    return raw ? (JSON.parse(raw) as CatalogEntry[]) : null
  } catch {
    return null
  }
}

async function loadCatalog(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    const entries = await client().getCatalog()
    catalog.value = entries ?? []
    cacheCatalog(catalog.value)
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
    const cached = readCache()
    if (cached) catalog.value = cached
  } finally {
    loading.value = false
  }
}

function byCategory(category: string): CatalogEntry[] {
  return catalog.value.filter((entry) => entry.category === category)
}

function byTag(tag: string): CatalogEntry[] {
  return catalog.value.filter((entry) => entry.tags.includes(tag))
}

function recent(n: number): CatalogEntry[] {
  return [...catalog.value].sort((a, b) => b.date.localeCompare(a.date)).slice(0, n)
}

async function rebuild(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    const tree = await client().getTree()
    const mdFiles = tree.filter((t) => t.path.endsWith('.md'))
    const entries: CatalogEntry[] = []
    for (const file of mdFiles) {
      const raw = await client().getFile(file.path)
      const { frontmatter } = parseFrontmatter(raw)
      const category = file.path.split('/')[0] ?? ''
      entries.push({ ...frontmatter, category, path: file.path })
    }
    catalog.value = entries
    cacheCatalog(entries)
    await client().writeCatalog(entries)
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}

async function getNote(path: string): Promise<Note> {
  const raw = await client().getFile(path)
  const { frontmatter, content } = parseFrontmatter(raw)
  const category = path.split('/')[0] ?? ''
  return { ...frontmatter, category, path, content, raw }
}

async function saveNote(input: {
  title: string
  tags: string[]
  category: string
  summary: string
  markdown: string
}): Promise<void> {
  const date = new Date().toISOString().slice(0, 10)
  const slug = slugify(input.title) || 'untitled'
  const path = `${input.category}/${date}-${slug}.md`
  const raw = [
    '---',
    `title: ${input.title}`,
    `date: ${date}`,
    `tags: [${input.tags.join(', ')}]`,
    `summary: ${input.summary}`,
    '---',
    '',
    input.markdown,
  ].join('\n')
  // 重拉最新 catalog（仓库为准）再合并，避免用陈旧内存态覆盖掉带外新增的笔记
  const existing = (await client().getCatalog()) ?? []
  const entry: CatalogEntry = {
    title: input.title,
    date,
    tags: input.tags,
    summary: input.summary,
    category: input.category,
    path,
  }
  const nextCatalog = [...existing.filter((e) => e.path !== path), entry]
  await client().writeNote({ path, raw, catalog: nextCatalog })
  catalog.value = nextCatalog
  cacheCatalog(nextCatalog)
}

export function useNotes() {
  return { catalog, loading, error, loadCatalog, byCategory, byTag, recent, rebuild, getNote, saveNote }
}