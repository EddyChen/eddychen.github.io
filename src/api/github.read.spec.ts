import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createGithubClient } from './github'

const fetchMock = vi.fn()
beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
})
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('validate', () => {
  it('GETs /user with bearer token and reports ok+login', async () => {
    fetchMock.mockResolvedValueOnce(json({ login: 'EddyChen' }))
    const res = await createGithubClient({ token: 't', owner: 'EddyChen', repo: 'notes' }).validate()
    expect(res).toEqual({ ok: true, login: 'EddyChen' })
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.github.com/user')
  })

  it('reports invalid on 401', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 401))
    const res = await createGithubClient({ token: 't', owner: 'EddyChen', repo: 'notes' }).validate()
    expect(res.ok).toBe(false)
  })

  it('throws a typed rate-limit error on 403 rate limit', async () => {
    fetchMock.mockResolvedValueOnce(json({ message: 'API rate limit exceeded' }, 403))
    await expect(
      createGithubClient({ token: 't', owner: 'EddyChen', repo: 'notes' }).validate(),
    ).rejects.toThrow(/rate limit/i)
  })
})

describe('read', () => {
  it('getCatalog decodes catalog.json; returns null on 404', async () => {
    const entries = [
      { title: 'Hello', date: '2026-12-26', tags: ['dev'], summary: '', category: 'dev', path: 'dev/hello.md' },
    ]
    fetchMock.mockResolvedValueOnce(
      json({ content: Buffer.from(JSON.stringify(entries)).toString('base64'), encoding: 'base64' }),
    )
    expect(await createGithubClient({ token: 't', owner: 'EddyChen', repo: 'notes' }).getCatalog()).toEqual(entries)
    fetchMock.mockResolvedValueOnce(json({}, 404))
    expect(await createGithubClient({ token: 't', owner: 'EddyChen', repo: 'notes' }).getCatalog()).toBeNull()
  })

  it('getFile base64-decodes utf-8 content', async () => {
    fetchMock.mockResolvedValueOnce(json({ content: Buffer.from('# hi').toString('base64') }))
    expect(await createGithubClient({ token: 't', owner: 'EddyChen', repo: 'notes' }).getFile('dev/hi.md')).toBe('# hi')
  })
})