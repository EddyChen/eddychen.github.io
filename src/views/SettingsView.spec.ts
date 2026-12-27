import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { mount } from '@vue/test-utils'

// Ruling(task 8): 简报 mock 每次 useAuth() 新建 {value}/vi.fn() → 测试与组件不共享实例、
// status 固定无法测 invalid、纯对象不被模板解包。改用测试体真实 ref + 懒闭包工厂：
// 工厂执行时只定义 useAuth（不读外部变量），mount 时 ref 已定义，模板自动解包生效。
const status = ref('unset')
const token = ref<string | null>(null)
const error = ref<string | null>(null)
const setToken = vi.fn()
const validate = vi.fn().mockResolvedValue(false)
const logout = vi.fn()
const getOwner = vi.fn(() => 'EddyChen')
const getRepo = vi.fn(() => 'notes')
const setLlmToken = vi.fn()
const clearLlmToken = vi.fn()
const getLlmToken = vi.fn(() => null)

vi.mock('../stores/auth', () => ({
  useAuth: () => ({ token, status, error, setToken, validate, logout, getOwner, getRepo, setLlmToken, clearLlmToken, getLlmToken }),
}))

const mockRebuild = vi.fn().mockResolvedValue(undefined)
vi.mock('../stores/notes', () => ({
  useNotes: () => ({
    rebuild: mockRebuild,
    loading: ref(false),
    error: ref(null),
    catalog: ref([]),
    recent: vi.fn(() => []),
    loadCatalog: vi.fn(),
    byCategory: vi.fn(() => []),
    byTag: vi.fn(() => []),
    getNote: vi.fn(),
  }),
}))

import SettingsView from './SettingsView.vue'

beforeEach(() => {
  vi.clearAllMocks()
  status.value = 'unset'
  token.value = null
  error.value = null
})

describe('SettingsView', () => {
  it('renders a token input and a save button', () => {
    const w = mount(SettingsView)
    expect(w.find('input[type="password"]').exists()).toBe(true)
    expect(w.find('button.save').exists()).toBe(true)
  })

  it('calls setToken then validate on save', async () => {
    const w = mount(SettingsView)
    await w.find('input').setValue('ghp_test')
    await w.find('button.save').trigger('click')
    expect(setToken).toHaveBeenCalledWith('ghp_test')
    expect(validate).toHaveBeenCalled()
  })

  it('shows an error hint when status is invalid', () => {
    status.value = 'invalid'
    error.value = 'token rejected'
    const w = mount(SettingsView)
    expect(w.html()).toMatch(/无效|invalid|失败/i)
  })

  it('has a rebuild-index button that calls rebuild (I-6)', async () => {
    const w = mount(SettingsView)
    expect(w.find('button.rebuild').exists()).toBe(true)
    await w.find('button.rebuild').trigger('click')
    expect(mockRebuild).toHaveBeenCalled()
  })

  it('renders an OpenRouter key input in an AI section', () => {
    const w = mount(SettingsView)
    const input = w.find('#llm-key')
    expect(input.exists()).toBe(true)
    expect(input.attributes('type')).toBe('password')
  })

  it('save calls setLlmToken with the input value', async () => {
    const w = mount(SettingsView)
    await w.find('#llm-key').setValue('test-llm-key')
    await w.find('button.llm-save').trigger('click')
    expect(setLlmToken).toHaveBeenCalledWith('test-llm-key')
  })

  it('clear calls clearLlmToken', async () => {
    const w = mount(SettingsView)
    await w.find('button.llm-clear').trigger('click')
    expect(clearLlmToken).toHaveBeenCalled()
  })
})