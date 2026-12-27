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
const mockLlmToken = ref<string | null>('test-key')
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
    getLlmToken: () => mockLlmToken.value,
  }),
}))
const mockOrganizeNote = vi.fn()
vi.mock('../lib/llm', () => ({
  // 延迟访问：vi.mock 工厂在 import 阶段执行，早于下方 const 初始化（TDZ）
  organizeNote: (...args: unknown[]) => mockOrganizeNote(...args),
}))

import WriteView from './WriteView.vue'

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }],
})

function mountWrite() {
  return mount(WriteView, { global: { plugins: [router] } })
}

const draft = {
  title: '银行与火锅',
  tags: ['bank', 'hotpot'],
  category: 'life',
  summary: '办卡吃火锅',
  markdown: '# 银行与火锅\n办卡吃火锅。',
}

beforeEach(() => {
  vi.clearAllMocks()
  mockSaveNote.mockResolvedValue(undefined)
  mockOrganizeNote.mockReset()
  mockStatus.value = 'valid'
  mockLlmToken.value = 'test-key'
})

describe('WriteView 两段式', () => {
  it('stage 1 by default: a raw textarea and an organize button, no editor fields', () => {
    const w = mountWrite()
    expect(w.find('#raw').exists()).toBe(true)
    expect(w.find('button.organize').exists()).toBe(true)
    expect(w.find('#title').exists()).toBe(false)
  })

  it('organize button disabled when raw is empty or whitespace', async () => {
    const w = mountWrite()
    expect(w.find('button.organize').attributes('disabled')).toBeDefined()
    await w.find('#raw').setValue('   ')
    expect(w.find('button.organize').attributes('disabled')).toBeDefined()
    await w.find('#raw').setValue('有内容')
    expect(w.find('button.organize').attributes('disabled')).toBeUndefined()
  })

  it('clicking organize with no llm key shows a settings prompt', async () => {
    mockLlmToken.value = null
    const w = mountWrite()
    expect(w.text()).toMatch(/设置.*OpenRouter|配置.*OpenRouter/i)
    await w.find('#raw').setValue('内容')
    await w.find('button.organize').trigger('click')
    expect(mockOrganizeNote).not.toHaveBeenCalled()
  })

  it('organize fills stage 2 with editable prefilled fields', async () => {
    mockOrganizeNote.mockResolvedValue(draft)
    const w = mountWrite()
    await w.find('#raw').setValue('今天去银行办卡然后去吃了火锅')
    await w.find('button.organize').trigger('click')
    await flushPromises()
    expect(mockOrganizeNote).toHaveBeenCalledWith('今天去银行办卡然后去吃了火锅', 'test-key')
    expect(w.find('#title').exists()).toBe(true)
    expect((w.get('#title').element as HTMLInputElement).value).toBe(draft.title)
    expect((w.get('#markdown').element as HTMLTextAreaElement).value).toBe(draft.markdown)
    expect(w.find('button.save').exists()).toBe(true)
  })

  it('organize failure keeps raw text and shows error', async () => {
    mockOrganizeNote.mockRejectedValue(new Error('免费模型池繁忙，请稍后重试'))
    const w = mountWrite()
    await w.find('#raw').setValue('今天去银行办卡')
    await w.find('button.organize').trigger('click')
    await flushPromises()
    expect((w.get('#raw').element as HTMLTextAreaElement).value).toBe('今天去银行办卡')
    expect(w.text()).toMatch(/繁忙|稍后重试/)
    expect(w.find('#title').exists()).toBe(false)
  })

  it('handwrite link jumps straight to the empty editor', async () => {
    const w = mountWrite()
    await w.find('a.handwrite').trigger('click')
    expect(w.find('#raw').exists()).toBe(false)
    expect(w.find('#title').exists()).toBe(true)
    expect((w.get('#title').element as HTMLInputElement).value).toBe('')
  })

  it('has title/tags/category/summary/markdown inputs and a live preview (handwritten)', async () => {
    const w = mountWrite()
    await w.find('a.handwrite').trigger('click')
    expect(w.find('#title').exists()).toBe(true)
    expect(w.find('select').exists()).toBe(true)
    expect(w.find('#markdown').exists()).toBe(true)
    expect(w.find('.preview').exists()).toBe(true)
  })

  it('on save builds frontmatter input and calls saveNote with title/category', async () => {
    const w = mountWrite()
    await w.find('a.handwrite').trigger('click')
    await w.find('#title').setValue('T')
    await w.find('button.save').trigger('click')
    await flushPromises()
    expect(mockSaveNote).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'T', category: 'dev' }),
    )
  })

  it('save in stage 2 calls saveNote with the draft fields', async () => {
    mockOrganizeNote.mockResolvedValue(draft)
    const w = mountWrite()
    await w.find('#raw').setValue('原文')
    await w.find('button.organize').trigger('click')
    await flushPromises()
    await w.find('button.save').trigger('click')
    await flushPromises()
    expect(mockSaveNote).toHaveBeenCalledWith(
      expect.objectContaining({ title: draft.title, category: draft.category }),
    )
  })

  it('shows success message after save and error message on failure', async () => {
    const w1 = mountWrite()
    await w1.find('a.handwrite').trigger('click')
    await w1.find('#title').setValue('T')
    await w1.find('button.save').trigger('click')
    await flushPromises()
    expect(w1.text()).toMatch(/已保存/)

    mockSaveNote.mockRejectedValue(new Error('rate limit exceeded'))
    const w2 = mountWrite()
    await w2.find('a.handwrite').trigger('click')
    await w2.find('#title').setValue('T')
    await w2.find('button.save').trigger('click')
    await flushPromises()
    expect(w2.text()).toMatch(/rate limit|失败|error/i)
  })

  it('back button returns to stage 1 preserving raw text', async () => {
    mockOrganizeNote.mockResolvedValue(draft)
    const w = mountWrite()
    await w.find('#raw').setValue('原文内容')
    await w.find('button.organize').trigger('click')
    await flushPromises()
    expect(w.find('#title').exists()).toBe(true)
    await w.find('button.back-to-raw').trigger('click')
    expect(w.find('#raw').exists()).toBe(true)
    expect((w.get('#raw').element as HTMLTextAreaElement).value).toBe('原文内容')
    expect(w.find('#title').exists()).toBe(false)
  })

  it('shows the raw stage when a token exists even if status is not yet validated (I-3)', () => {
    mockStatus.value = 'unset'
    const w = mountWrite()
    expect(w.find('.need-auth').exists()).toBe(false)
    expect(w.find('#raw').exists()).toBe(true)
  })

  it('reorganize button disabled in handwrite mode (empty raw)', async () => {
    const w = mountWrite()
    await w.find('a.handwrite').trigger('click')
    const reorganize = w.findAll('button.secondary')[0]
    expect(reorganize.attributes('disabled')).toBeDefined()
  })

  it('organize failure in stage 2 shows organize prefix not save prefix', async () => {
    mockOrganizeNote.mockResolvedValue(draft)
    const w = mountWrite()
    await w.find('#raw').setValue('原文')
    await w.find('button.organize').trigger('click')
    await flushPromises()
    expect(w.find('#title').exists()).toBe(true)
    mockOrganizeNote.mockRejectedValue(new Error('免费模型池繁忙，请稍后重试'))
    const reorganize = w.findAll('button.secondary')[0]
    expect(reorganize.attributes('disabled')).toBeUndefined()
    await reorganize.trigger('click')
    await flushPromises()
    expect(w.text()).toMatch(/整理失败/)
    expect(w.text()).not.toMatch(/保存失败/)
  })
})