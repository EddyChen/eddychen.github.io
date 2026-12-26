import { describe, it, expect } from 'vitest'
import { searchNotes } from './search'

const catalog = [
  { title: 'Vue Router notes', date: '2026-12-26', tags: ['vue'], summary: 'hash routing', category: 'dev', path: 'dev/a.md' },
  { title: 'Coffee brewing', date: '2026-12-20', tags: ['life'], summary: 'v60 method', category: 'life', path: 'life/b.md' },
] as any

describe('searchNotes', () => {
  it('matches by title', () =>
    expect(searchNotes(catalog, 'router').map((e) => e.title)).toEqual(['Vue Router notes']))
  it('matches by tag', () =>
    expect(searchNotes(catalog, 'life').map((e) => e.title)).toEqual(['Coffee brewing']))
  it('matches by summary', () =>
    expect(searchNotes(catalog, 'v60').map((e) => e.title)).toEqual(['Coffee brewing']))
  it('empty query returns all entries', () => expect(searchNotes(catalog, '')).toHaveLength(2))
})