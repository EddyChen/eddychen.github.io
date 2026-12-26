import { describe, it, expect } from 'vitest'
import { parseFrontmatter } from './frontmatter'

describe('parseFrontmatter', () => {
  it('parses a complete block and strips it from content', () => {
    const raw = '---\ntitle: Hello\ndate: 2026-12-26\ntags: [dev, vue]\nsummary: A note\n---\n\nBody text.'
    const { frontmatter, content } = parseFrontmatter(raw)
    expect(frontmatter).toEqual({ title: 'Hello', date: '2026-12-26', tags: ['dev', 'vue'], summary: 'A note' })
    expect(content).toBe('\n\nBody text.')
  })

  it('returns empty frontmatter and full content when block absent', () => {
    const { frontmatter, content } = parseFrontmatter('# Heading\n\nBody')
    expect(frontmatter).toEqual({ title: '', date: '', tags: [], summary: '' })
    expect(content).toBe('# Heading\n\nBody')
  })

  it('tolerates malformed yaml without throwing', () => {
    expect(() => parseFrontmatter('---\ntitle: : :\n---\nbody')).not.toThrow()
  })
})