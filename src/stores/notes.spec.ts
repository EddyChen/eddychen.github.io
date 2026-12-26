import { describe, it, expect, vi, beforeEach } from 'vitest'
vi.mock('../api/github', () => ({
  createGithubClient: vi.fn(),
  GithubError: class extends Error {},
  RateLimitError: class extends Error {},
  ConflictError: class extends Error {},
}))
vi.mock('../stores/auth', () => ({
  useAuth: () => ({
    getToken: () => 't',
    getOwner: () => 'EddyChen',
    getRepo: () => 'notes',
    status: { value: 'valid' },
  }),
}))
import { createGithubClient } from '../api/github'
import { useNotes } from './notes'
import { parseFrontmatter } from '../lib/frontmatter'

const client = {
  getCatalog: vi.fn(),
  getTree: vi.fn(),
  getFile: vi.fn(),
  writeNote: vi.fn(),
  writeCatalog: vi.fn(),
}
beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  vi.mocked(createGithubClient).mockReturnValue(client as never)
})

describe('useNotes', () => {
  it('loadCatalog returns entries; empty list + no crash when catalog.json missing (null)', async () => {
    client.getCatalog.mockResolvedValueOnce(null)
    const { loadCatalog, catalog } = useNotes()
    await loadCatalog()
    expect(catalog.value).toEqual([])
  })

  it('byCategory/byTag/recent filter correctly', async () => {
    client.getCatalog.mockResolvedValue([
      { title: 'A', date: '2026-12-26', tags: ['dev'], summary: '', category: 'dev', path: 'dev/a.md' },
      { title: 'B', date: '2026-12-25', tags: ['life'], summary: '', category: 'life', path: 'life/b.md' },
    ] as never)
    const { loadCatalog, byCategory, byTag, recent } = useNotes()
    await loadCatalog()
    expect(byCategory('dev').map((e) => e.title)).toEqual(['A'])
    expect(byTag('life').map((e) => e.title)).toEqual(['B'])
    expect(recent(1).map((e) => e.title)).toEqual(['A'])
  })

  it('rebuild scans tree, parses each .md, derives category from path, writes catalog', async () => {
    client.getTree.mockResolvedValue([{ path: 'dev/x.md', type: 'blob', sha: 's' }] as never)
    client.getFile.mockResolvedValue('---\ntitle: X\ndate: 2026-12-26\ntags: []\nsummary: s\n---\nbody')
    client.writeCatalog.mockResolvedValue(undefined)
    const { rebuild, catalog } = useNotes()
    await rebuild()
    expect(catalog.value[0]).toMatchObject({ title: 'X', category: 'dev', path: 'dev/x.md' })
    expect(client.writeCatalog).toHaveBeenCalled()
  })

  it('getNote returns a flat note with title/content/category', async () => {
    client.getFile.mockResolvedValue('---\ntitle: X\n---\nbody')
    const { getNote } = useNotes()
    const note = await getNote('dev/x.md')
    expect(note.title).toBe('X') // ruling: flat Note (not note.frontmatter.title)
    expect(note.content).toContain('body')
    expect(note.category).toBe('dev')
  })

  it('saveNote builds path+frontmatter, merges latest catalog, calls writeNote, updates catalog', async () => {
    client.getCatalog.mockResolvedValue([])
    client.writeNote.mockResolvedValue(undefined)
    const { saveNote, catalog } = useNotes()
    await saveNote({ title: 'My Note', tags: ['dev'], category: 'dev', summary: 's', markdown: 'body' })
    expect(client.writeNote).toHaveBeenCalled()
    const arg = client.writeNote.mock.calls[0][0] as { path: string; raw: string; catalog: unknown[] }
    expect(arg.path).toMatch(/^dev\/\d{4}-\d{2}-\d{2}-my-note\.md$/)
    expect(arg.raw).toContain('title: My Note')
    expect(arg.catalog).toHaveLength(1)
    expect(catalog.value).toHaveLength(1)
  })

  it('saveNote escapes special-char titles/summaries so frontmatter round-trips (I-4)', async () => {
    client.getCatalog.mockResolvedValue([])
    client.writeNote.mockResolvedValue(undefined)
    const { saveNote } = useNotes()
    await saveNote({ title: 'Vue: 入门指南', tags: ['dev', 'vue'], category: 'dev', summary: 'a: b, c', markdown: 'body' })
    const arg = client.writeNote.mock.calls[0][0] as { raw: string }
    const { frontmatter } = parseFrontmatter(arg.raw)
    expect(frontmatter.title).toBe('Vue: 入门指南')
    expect(frontmatter.summary).toBe('a: b, c')
    expect(frontmatter.tags).toEqual(['dev', 'vue'])
  })

  it('saveNote appends -2 suffix on same-day same-title collision instead of overwriting (I-5)', async () => {
    const date = new Date().toISOString().slice(0, 10)
    client.getCatalog.mockResolvedValue([
      { title: 'My Note', date, tags: [], summary: '', category: 'dev', path: `dev/${date}-my-note.md` },
    ])
    client.writeNote.mockResolvedValue(undefined)
    const { saveNote } = useNotes()
    await saveNote({ title: 'My Note', tags: [], category: 'dev', summary: '', markdown: 'body' })
    const arg = client.writeNote.mock.calls[0][0] as { path: string }
    expect(arg.path).toBe(`dev/${date}-my-note-2.md`)
  })
})