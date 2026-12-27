import { describe, it, expect, vi, beforeEach } from 'vitest'
vi.mock('../api/github', () => ({
  createGithubClient: vi.fn(() => ({ validate: vi.fn() })),
  GithubError: class extends Error {},
}))
import { useAuth } from './auth'
import { createGithubClient } from '../api/github'

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})

describe('useAuth', () => {
  it('setToken persists to localStorage nn.token and getToken reads it', () => {
    const { setToken, getToken } = useAuth()
    setToken('abc')
    expect(getToken()).toBe('abc')
    expect(localStorage.getItem('nn.token')).toBe('abc')
  })

  it('validate sets status valid when client.validate ok', async () => {
    vi.mocked(createGithubClient).mockReturnValue({
      validate: vi.fn().mockResolvedValue({ ok: true, login: 'EddyChen' }),
    } as never)
    const { setToken, validate, status } = useAuth()
    setToken('abc')
    await validate()
    expect(status.value).toBe('valid')
  })

  it('logout clears token and resets status', () => {
    const { setToken, logout, getToken, status } = useAuth()
    setToken('abc')
    logout()
    expect(getToken()).toBeNull()
    expect(status.value).toBe('unset')
  })

  it('setLlmToken persists to localStorage nn.openrouter and getLlmToken reads it', () => {
    const { setLlmToken, getLlmToken } = useAuth()
    setLlmToken('test-llm-key')
    expect(getLlmToken()).toBe('test-llm-key')
    expect(localStorage.getItem('nn.openrouter')).toBe('test-llm-key')
  })

  it('clearLlmToken removes nn.openrouter and getLlmToken returns null', () => {
    const { setLlmToken, clearLlmToken, getLlmToken } = useAuth()
    setLlmToken('test-llm-key')
    clearLlmToken()
    expect(getLlmToken()).toBeNull()
    expect(localStorage.getItem('nn.openrouter')).toBeNull()
  })
})