import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { ref } from 'vue'

const mockSaveNote = vi.fn().mockResolvedValue(undefined)
vi.mock('../stores/notes', () => ({
  useNotes: () => ({
    saveNote: mockSaveNote,
    catalog: ref([]),
    recent: vi.fn(() => []),
    loadCatalog: vi.fn().mockResolvedValue(undefined),
    byCategory: vi.fn(() => []),
    byTag: vi.fn(() => []),
    getNote: vi.fn(),
    rebuild: vi.fn(),
    loading: ref(false),
    error: ref(null),
  }),
}))
const mockStatus = ref('valid')
vi.mock('../stores/auth', () => ({
  useAuth: () => ({
    status: mockStatus,
    token: ref('t'),
    error: ref(null),
    setToken: vi.fn(),
    getToken: () => 't',
    validate: vi.fn(),
    logout: vi.fn(),
    getOwner: () => 'EddyChen',
    getRepo: () => 'notes',
  }),
}))

import WriteView from './WriteView.vue'

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }],
})

function mountWrite() {
  return mount(WriteView, { global: { plugins: [router] } })
}

beforeEach(() => {
  vi.clearAllMocks()
  mockSaveNote.mockResolvedValue(undefined)
  mockStatus.value = 'valid'
})

describe('WriteView', () => {
  it('has title/tags/category/summary/markdown inputs and a live preview', () => {
    const w = mountWrite()
    expect(w.find('#title').exists()).toBe(true)
    expect(w.find('select').exists()).toBe(true)
    expect(w.find('textarea').exists()).toBe(true)
    expect(w.find('.preview').exists()).toBe(true)
  })

  it('on save builds frontmatter input and calls saveNote with title/category', async () => {
    const w = mountWrite()
    await w.find('#title').setValue('T')
    await w.find('button.save').trigger('click')
    await flushPromises()
    expect(mockSaveNote).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'T', category: 'dev' }),
    )
  })

  it('shows success message after save and error message on failure', async () => {
    const w1 = mountWrite()
    await w1.find('#title').setValue('T')
    await w1.find('button.save').trigger('click')
    await flushPromises()
    expect(w1.text()).toMatch(/已保存/)

    mockSaveNote.mockRejectedValue(new Error('rate limit exceeded'))
    const w2 = mountWrite()
    await w2.find('#title').setValue('T')
    await w2.find('button.save').trigger('click')
    await flushPromises()
    expect(w2.text()).toMatch(/rate limit|失败|error/i)
  })

  it('shows the editor when a token exists even if status is not yet validated (I-3)', () => {
    mockStatus.value = 'unset'
    const w = mountWrite()
    expect(w.find('.need-auth').exists()).toBe(false)
    expect(w.find('#title').exists()).toBe(true)
  })
})