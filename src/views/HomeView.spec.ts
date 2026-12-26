import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'

// Ruling(task 9): 简报测试 2/3 是占位注释，补全为真实断言。mock 用测试体 ref + 懒闭包
// （工厂执行时只定义 useNotes/searchNotes，mount 时才读外部变量，避免 TDZ）。
const mockCatalog = ref<Array<Record<string, unknown>>>([])
const mockRecent = vi.fn(() => mockCatalog.value.slice(0, 5))
const mockLoadCatalog = vi.fn().mockResolvedValue(undefined)
const mockByCategory = vi.fn(() => [] as unknown[])
const mockError = ref<string | null>(null)
vi.mock('../stores/notes', () => ({
  useNotes: () => ({
    catalog: mockCatalog,
    recent: mockRecent,
    loadCatalog: mockLoadCatalog,
    byCategory: mockByCategory,
    loading: ref(false),
    error: mockError,
  }),
}))
const mockSearch = vi.fn((cat: Array<Record<string, unknown>>, q: string) =>
  q.trim() ? cat.filter((e) => String(e.title).toLowerCase().includes(q.toLowerCase())) : cat,
)
vi.mock('../lib/search', () => ({ searchNotes: (cat: Array<Record<string, unknown>>, q: string) => mockSearch(cat, q) }))

import HomeView from './HomeView.vue'

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }],
})

function mountHome() {
  return mount(HomeView, { global: { plugins: [router] } })
}

beforeEach(() => {
  vi.clearAllMocks()
  mockCatalog.value = []
  mockError.value = null
})

describe('HomeView', () => {
  it('renders the intro name 月下爲君 and a repo link', () => {
    const w = mountHome()
    expect(w.text()).toContain('月下爲君')
    expect(w.find('a[href]').exists()).toBe(true)
  })

  it('shows recent notes as cards and an empty state when catalog empty', async () => {
    mockCatalog.value = [
      { title: 'Alpha', date: '2026-12-26', tags: [], summary: 's', category: 'dev', path: 'dev/alpha.md' },
    ]
    const w = mountHome()
    await w.vm.$nextTick()
    expect(w.text()).toContain('Alpha')

    mockCatalog.value = []
    const w2 = mountHome()
    await w2.vm.$nextTick()
    expect(w2.text()).toMatch(/还没有|暂无|空/)
  })

  it('search box filters cards via searchNotes', async () => {
    mockCatalog.value = [
      { title: 'Vue Router', date: '2026-12-26', tags: [], summary: '', category: 'dev', path: 'dev/a.md' },
      { title: 'Coffee', date: '2026-12-20', tags: [], summary: '', category: 'life', path: 'life/b.md' },
    ]
    const w = mountHome()
    await w.vm.$nextTick()
    await w.find('input').setValue('Vue')
    await w.vm.$nextTick()
    expect(mockSearch).toHaveBeenCalled()
    expect(w.text()).toContain('Vue Router')
    expect(w.text()).not.toContain('Coffee')
  })

  it('shows error banner when catalog load fails (I-8)', async () => {
    mockError.value = 'token rejected'
    const w = mountHome()
    await w.vm.$nextTick()
    expect(w.text()).toMatch(/加载失败|检查|设置/)
  })
})