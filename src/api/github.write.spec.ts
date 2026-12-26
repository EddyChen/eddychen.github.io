import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createGithubClient } from './github'

const fetchMock = vi.fn()
beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
})
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

// 一次原子写成功的 6 个前置响应（GET ref → GET commit → 2×blob → tree → commit）。
const okSeq = () => [
  json({ object: { sha: 'commitsha' } }), // GET /git/ref/heads/main
  json({ tree: { sha: 'basetree' } }), // GET /git/commits/{sha} → base tree
  json({ sha: 'blobNote' }), // POST /git/blobs (note)
  json({ sha: 'blobCatalog' }), // POST /git/blobs (catalog.json)
  json({ sha: 'newtree' }), // POST /git/trees
  json({ sha: 'newcommit' }), // POST /git/commits
]

describe('writeNote', () => {
  it('creates blobs, tree, commit and updates ref — one atomic commit', async () => {
    const client = createGithubClient({ token: 't', owner: 'EddyChen', repo: 'notes' })
    for (const r of okSeq()) fetchMock.mockResolvedValueOnce(r)
    fetchMock.mockResolvedValueOnce(json({ object: { sha: 'newcommit' } })) // PATCH ref

    await client.writeNote({ path: 'dev/hello.md', raw: '---\ntitle: Hello\n---\nbody', catalog: [] })

    const calls = fetchMock.mock.calls.map((c) => `${(c[1] as RequestInit | undefined)?.method || 'GET'} ${c[0]}`)
    expect(calls.some((m) => m.includes('git/blobs'))).toBe(true)
    expect(calls.some((m) => m.includes('git/trees'))).toBe(true)
    expect(calls.some((m) => m.includes('git/commits'))).toBe(true)
    expect(calls.some((m) => m.startsWith('PATCH') && m.includes('git/refs/heads/main'))).toBe(true)
  })

  it('refetches base and retries once when PATCH ref hits 422, then succeeds', async () => {
    const client = createGithubClient({ token: 't', owner: 'EddyChen', repo: 'notes' })
    // 第一次：序列 OK，PATCH ref → 422 冲突
    for (const r of okSeq()) fetchMock.mockResolvedValueOnce(r)
    fetchMock.mockResolvedValueOnce(json({ message: 'conflict' }, 422))
    // 重试：重新拉 base、再走一遍序列，PATCH ref → OK
    for (const r of okSeq()) fetchMock.mockResolvedValueOnce(r)
    fetchMock.mockResolvedValueOnce(json({ object: { sha: 'newcommit' } }))

    await expect(client.writeNote({ path: 'dev/hello.md', raw: 'x', catalog: [] })).resolves.toBeUndefined()

    const patches = fetchMock.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === 'PATCH')
    expect(patches.length).toBe(2) // 冲突后重试了一次
  })
})

describe('writeCatalog', () => {
  it('commits only catalog.json (one blob), no note file', async () => {
    const client = createGithubClient({ token: 't', owner: 'EddyChen', repo: 'notes' })
    fetchMock
      .mockResolvedValueOnce(json({ object: { sha: 'commitsha' } })) // GET ref
      .mockResolvedValueOnce(json({ tree: { sha: 'basetree' } })) // GET commit
      .mockResolvedValueOnce(json({ sha: 'blobCatalog' })) // POST blob (catalog only)
      .mockResolvedValueOnce(json({ sha: 'newtree' })) // POST tree
      .mockResolvedValueOnce(json({ sha: 'newcommit' })) // POST commit
      .mockResolvedValueOnce(json({ object: { sha: 'newcommit' } })) // PATCH ref

    await client.writeCatalog([{ title: 'X', date: '2026-12-26', tags: [], summary: '', category: 'dev', path: 'dev/x.md' }])

    const calls = fetchMock.mock.calls.map((c) => `${(c[1] as RequestInit | undefined)?.method || 'GET'} ${c[0]}`)
    expect(calls.filter((m) => m.includes('git/blobs')).length).toBe(1) // catalog-only: exactly 1 blob
    expect(calls.some((m) => m.startsWith('PATCH') && m.includes('git/refs/heads/main'))).toBe(true)
  })
})