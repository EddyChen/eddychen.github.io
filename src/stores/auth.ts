import { ref, type Ref } from 'vue'
import { createGithubClient } from '../api/github'

const TOKEN_KEY = 'nn.token'
const OWNER_KEY = 'nn.owner'
const REPO_KEY = 'nn.repo'
const LLM_KEY = 'nn.openrouter'
const DEFAULT_OWNER = 'EddyChen'
const DEFAULT_REPO = 'notes'

export type AuthStatus = 'unset' | 'validating' | 'valid' | 'invalid'

// 模块级单例状态：所有 useAuth() 调用共享同一份 ref。
const token: Ref<string | null> = ref<string | null>(null)
const llmToken: Ref<string | null> = ref<string | null>(null)
const status: Ref<AuthStatus> = ref<AuthStatus>('unset')
const error: Ref<string | null> = ref<string | null>(null)

let initialized = false

function ensureInit(): void {
  if (initialized) return
  initialized = true
  try {
    const stored = localStorage.getItem(TOKEN_KEY)
    if (stored) token.value = stored
    const storedLlm = localStorage.getItem(LLM_KEY)
    if (storedLlm) llmToken.value = storedLlm
  } catch {
    /* localStorage 不可用（ SSR / 隐私模式）*/
  }
}

function getOwner(): string {
  try {
    return localStorage.getItem(OWNER_KEY) || DEFAULT_OWNER
  } catch {
    return DEFAULT_OWNER
  }
}

function getRepo(): string {
  try {
    return localStorage.getItem(REPO_KEY) || DEFAULT_REPO
  } catch {
    return DEFAULT_REPO
  }
}

function setToken(t: string): void {
  token.value = t
  try {
    localStorage.setItem(TOKEN_KEY, t)
  } catch {
    /* ignore */
  }
}

function getToken(): string | null {
  ensureInit()
  return token.value
}

function setLlmToken(t: string): void {
  llmToken.value = t
  try {
    localStorage.setItem(LLM_KEY, t)
  } catch {
    /* ignore */
  }
}

function getLlmToken(): string | null {
  ensureInit()
  return llmToken.value
}

function clearLlmToken(): void {
  llmToken.value = null
  try {
    localStorage.removeItem(LLM_KEY)
  } catch {
    /* ignore */
  }
}

async function validate(): Promise<boolean> {
  ensureInit()
  const t = token.value
  if (!t) {
    status.value = 'invalid'
    error.value = 'no token set'
    return false
  }
  status.value = 'validating'
  try {
    const client = createGithubClient({ token: t, owner: getOwner(), repo: getRepo() })
    const res = await client.validate()
    if (res.ok) {
      status.value = 'valid'
      error.value = null
      return true
    }
    status.value = 'invalid'
    error.value = 'token rejected'
    return false
  } catch (e) {
    // RateLimitError / 网络错误统一归为 invalid，并带上 message 供 UI 展示
    status.value = 'invalid'
    error.value = e instanceof Error ? e.message : String(e)
    return false
  }
}

function logout(): void {
  token.value = null
  status.value = 'unset'
  error.value = null
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* ignore */
  }
}

export function useAuth() {
  ensureInit()
  return { token, status, error, setToken, getToken, validate, logout, getOwner, getRepo, setLlmToken, getLlmToken, clearLlmToken }
}