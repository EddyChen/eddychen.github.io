import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { ref } from 'vue'

const mockByCategory = vi.fn(() => [] as Array<Record<string, unknown>>)
const mockByTag = vi.fn(() => [] as Array<Record<string, unknown>>)
const mockCatalog = ref<Array<Record<string, unknown>>>([])
const mockLoadCatalog = vi.fn().mockResolvedValue(undefined)
const mockError = ref<string | null>(null)
vi.mock('../stores/notes', () => ({
  useNotes: () => ({
    byCategory: mockByCategory,
    byTag: mockByTag,
    catalog: mockCatalog,
    recent: vi.fn(() => mockCatalog.value.slice(0, 5)),
    loadCatalog: mockLoadCatalog,
    loading: ref(false),
    error: mockError,
  }),
}))

import NotesView from './NotesView.vue'

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/notes', name: 'notes', component: NotesView },
    { path: '/:pathMatch(.*)*', component: { render: () => null } },
  ],
})

beforeEach(() => {
  vi.clearAllMocks()
  mockCatalog.value = []
  mockByCategory.mockReturnValue([])
  mockByTag.mockReturnValue([])
  mockError.value = null
})

describe('NotesView', () => {
  it('filters by category from route query and renders cards', async () => {
    mockByCategory.mockReturnValue([
      { title: 'Dev Note', date: '2026-12-26', tags: ['dev'], summary: '', category: 'dev', path: 'dev/n.md' },
    ])
    await router.push('/notes?category=dev')
    await router.isReady()
    const w = mount(NotesView, { global: { plugins: [router] } })
    expect(mockByCategory).toHaveBeenCalledWith('dev')
    expect(w.text()).toContain('Dev Note')
  })

  it('shows empty state when no matches', async () => {
    mockByCategory.mockReturnValue([])
    await router.push('/notes?category=none')
    await router.isReady()
    const w = mount(NotesView, { global: { plugins: [router] } })
    expect(w.text()).toMatch(/没有|暂无|无匹配/)
  })

  it('loads catalog on mount when empty (I-2)', async () => {
    mockCatalog.value = []
    await router.push('/notes?category=dev')
    await router.isReady()
    mount(NotesView, { global: { plugins: [router] } })
    expect(mockLoadCatalog).toHaveBeenCalled()
  })

  it('shows error banner instead of empty state when load fails (I-8)', async () => {
    mockError.value = 'token rejected'
    mockByCategory.mockReturnValue([])
    await router.push('/notes?category=dev')
    await router.isReady()
    const w = mount(NotesView, { global: { plugins: [router] } })
    expect(w.text()).toMatch(/加载失败|检查|设置/)
  })
})