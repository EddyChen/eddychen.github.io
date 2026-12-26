import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { ref } from 'vue'

const mockGetNote = vi.fn()
vi.mock('../stores/notes', () => ({
  useNotes: () => ({
    getNote: mockGetNote,
    catalog: ref([]),
    recent: vi.fn(() => []),
    loadCatalog: vi.fn().mockResolvedValue(undefined),
    byCategory: vi.fn(() => []),
    byTag: vi.fn(() => []),
    loading: ref(false),
    error: ref(null),
  }),
}))

import NoteView from './NoteView.vue'

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/note/:path(.*)', name: 'note', component: NoteView },
    { path: '/:pathMatch(.*)*', component: { render: () => null } },
  ],
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('NoteView', () => {
  it('renders sanitized markdown (no <script>) and a clickable TOC anchor', async () => {
    mockGetNote.mockResolvedValue({
      title: 'X',
      date: '2026-12-26',
      tags: [],
      summary: '',
      category: 'dev',
      path: 'dev/x.md',
      content: '## Heading\n\n<script>alert(1)</script>\n\nbody',
      raw: '',
    })
    await router.push('/note/dev/x.md')
    await router.isReady()
    const w = mount(NoteView, { global: { plugins: [router] } })
    await flushPromises()
    await w.vm.$nextTick()
    expect(w.html()).not.toContain('<script')
    expect(w.find('a[href="#heading"]').exists()).toBe(true)
  })

  it('shows not-found when getNote fails', async () => {
    mockGetNote.mockRejectedValue(new Error('not found'))
    await router.push('/note/dev/missing.md')
    await router.isReady()
    const w = mount(NoteView, { global: { plugins: [router] } })
    await flushPromises()
    await w.vm.$nextTick()
    expect(w.text()).toMatch(/未找到|not found/)
  })

  it('TOC click scrolls to the heading instead of navigating away (I-7)', async () => {
    const scrollSpy = vi.fn()
    Element.prototype.scrollIntoView = scrollSpy
    mockGetNote.mockResolvedValue({
      title: 'X', date: '2026-12-26', tags: [], summary: '', category: 'dev', path: 'dev/x.md',
      content: '## Heading\n\nbody', raw: '',
    })
    await router.push('/note/dev/x.md')
    await router.isReady()
    const w = mount(NoteView, { global: { plugins: [router] }, attachTo: document.body })
    await flushPromises()
    await w.vm.$nextTick()
    await w.find('.toc a').trigger('click')
    expect(scrollSpy).toHaveBeenCalled()
  })
})