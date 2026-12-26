import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { ref } from 'vue'

const mockByCategory = vi.fn(() => [] as Array<Record<string, unknown>>)
const mockByTag = vi.fn(() => [] as Array<Record<string, unknown>>)
const mockCatalog = ref<Array<Record<string, unknown>>>([])
vi.mock('../stores/notes', () => ({
  useNotes: () => ({
    byCategory: mockByCategory,
    byTag: mockByTag,
    catalog: mockCatalog,
    recent: vi.fn(() => mockCatalog.value.slice(0, 5)),
    loadCatalog: vi.fn().mockResolvedValue(undefined),
    loading: ref(false),
    error: ref(null),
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
})