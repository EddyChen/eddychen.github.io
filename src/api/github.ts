import type { CatalogEntry, TreeEntry } from '../types'

const API = 'https://api.github.com'
const BRANCH = 'main'

export class GithubError extends Error {
  status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.name = 'GithubError'
    this.status = status
  }
}

export class RateLimitError extends GithubError {
  constructor(message = 'API rate limit exceeded') {
    super(message, 403)
    this.name = 'RateLimitError'
  }
}

export class ConflictError extends GithubError {
  constructor(message = 'conflict while updating ref') {
    super(message, 422)
    this.name = 'ConflictError'
  }
}

export interface GithubClient {
  validate(): Promise<{ ok: boolean; login?: string }>
  getTree(): Promise<TreeEntry[]>
  getFile(path: string): Promise<string>
  getCatalog(): Promise<CatalogEntry[] | null>
  writeNote(input: { path: string; raw: string; catalog: CatalogEntry[] }): Promise<void>
  writeCatalog(catalog: CatalogEntry[]): Promise<void>
}

// base64 → utf-8（浏览器安全；GitHub contents 的 base64 可能含换行）
function decodeBase64Utf8(b64: string): string {
  const binary = atob(b64.replace(/\n/g, ''))
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

// utf-8 → base64（浏览器安全）
function encodeBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary)
}

export function createGithubClient(opts: { token: string; owner: string; repo: string }): GithubClient {
  const { token, owner, repo } = opts
  const repoBase = `${API}/repos/${owner}/${repo}`

  async function request(url: string, init: RequestInit = {}): Promise<Response> {
    return fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
    })
  }

  async function throwTyped(res: Response): Promise<never> {
    let message = ''
    try {
      const body = (await res.json()) as { message?: string }
      message = body.message || ''
    } catch {
      /* 非 JSON 响应体 */
    }
    if (res.status === 403 && /rate limit/i.test(message)) {
      throw new RateLimitError(message || 'API rate limit exceeded')
    }
    throw new GithubError(message || `GitHub API error ${res.status}`, res.status)
  }

  async function getJson(url: string, init?: RequestInit): Promise<unknown> {
    const res = await request(url, init)
    if (!res.ok) await throwTyped(res)
    return res.json()
  }

  // 读单个文件内容并解码；404 返回 null（供 getCatalog 区分"无 catalog"）
  async function getContentOrNull(path: string): Promise<string | null> {
    const res = await request(`${repoBase}/contents/${path}`)
    if (res.status === 404) return null
    if (!res.ok) await throwTyped(res)
    const data = (await res.json()) as { content?: string }
    if (!data.content) return null
    return decodeBase64Utf8(data.content)
  }

  // 原子提交多个文件：ref → commit(base tree) → 逐个 blob → tree → commit → PATCH ref。
  // PATCH 遇 409/422 抛 ConflictError（由 withRetry 触发重拉 base 重试）。
  async function atomicCommit(files: Array<{ path: string; content: string }>, message: string): Promise<void> {
    const ref = (await getJson(`${repoBase}/git/ref/heads/${BRANCH}`)) as { object?: { sha?: string } }
    const commitSha = ref.object?.sha
    if (!commitSha) throw new GithubError('could not resolve ref sha')

    const head = (await getJson(`${repoBase}/git/commits/${commitSha}`)) as { tree?: { sha?: string } }
    const baseTreeSha = head.tree?.sha
    if (!baseTreeSha) throw new GithubError('could not resolve base tree sha')

    const tree: Array<{ path: string; mode: string; type: string; sha: string }> = []
    for (const f of files) {
      const blob = (await getJson(`${repoBase}/git/blobs`, {
        method: 'POST',
        body: JSON.stringify({ content: encodeBase64Utf8(f.content), encoding: 'base64' }),
      })) as { sha?: string }
      if (!blob.sha) throw new GithubError(`blob creation failed: ${f.path}`)
      tree.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.sha })
    }

    const newTree = (await getJson(`${repoBase}/git/trees`, {
      method: 'POST',
      body: JSON.stringify({ base_tree: baseTreeSha, tree }),
    })) as { sha?: string }
    if (!newTree.sha) throw new GithubError('tree creation failed')

    const newCommit = (await getJson(`${repoBase}/git/commits`, {
      method: 'POST',
      body: JSON.stringify({ message, tree: newTree.sha, parents: [commitSha] }),
    })) as { sha?: string }
    if (!newCommit.sha) throw new GithubError('commit creation failed')

    const res = await request(`${repoBase}/git/refs/heads/${BRANCH}`, {
      method: 'PATCH',
      body: JSON.stringify({ sha: newCommit.sha }),
    })
    if (res.status === 409 || res.status === 422) {
      throw new ConflictError(`ref update conflict (${res.status})`)
    }
    if (!res.ok) await throwTyped(res)
  }

  // 冲突时重拉 base 重试一次；仍冲突则抛原错
  async function withRetry(fn: () => Promise<void>): Promise<void> {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await fn()
        return
      } catch (e) {
        if (e instanceof ConflictError && attempt === 0) continue
        throw e
      }
    }
  }

  return {
    async validate() {
      const res = await request(`${API}/user`)
      if (res.status === 401) return { ok: false }
      if (!res.ok) await throwTyped(res)
      const data = (await res.json()) as { login?: string }
      return { ok: true, login: data.login }
    },

    async getTree() {
      const data = (await getJson(`${repoBase}/git/trees/${BRANCH}?recursive=1`)) as {
        tree?: Array<{ path: string; type: string; sha: string }>
      }
      return (data.tree || [])
        .filter((t) => t.type === 'blob')
        .map((t) => ({ path: t.path, type: 'blob' as const, sha: t.sha }))
    },

    async getFile(path: string) {
      const content = await getContentOrNull(path)
      if (content === null) throw new GithubError(`file not found: ${path}`, 404)
      return content
    },

    async getCatalog() {
      const content = await getContentOrNull('catalog.json')
      if (content === null) return null
      try {
        return JSON.parse(content) as CatalogEntry[]
      } catch {
        throw new GithubError('catalog.json is not valid JSON')
      }
    },

    async writeNote(input) {
      await withRetry(() =>
        atomicCommit(
          [
            { path: input.path, content: input.raw },
            { path: 'catalog.json', content: JSON.stringify(input.catalog) },
          ],
          `chore(notes): update ${input.path}`,
        ),
      )
    },

    async writeCatalog(catalog) {
      await withRetry(() =>
        atomicCommit([{ path: 'catalog.json', content: JSON.stringify(catalog) }], 'chore(notes): rebuild catalog'),
      )
    },
  }
}