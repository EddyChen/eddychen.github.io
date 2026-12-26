import { describe, it, expect } from 'vitest'
import { renderMarkdown, extractToc } from './markdown'

describe('renderMarkdown', () => {
  it('renders headings, code and links', () => {
    const html = renderMarkdown('# Title\n\nSome `code`.\n\n[link](https://example.com)')
    expect(html).toContain('<h1')
    expect(html).toContain('Title')
    expect(html).toContain('href="https://example.com"')
  })

  it('strips script tags and inline event handlers', () => {
    const html = renderMarkdown('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('onerror')
  })

  it('neutralizes javascript: urls', () => {
    expect(renderMarkdown('[x](javascript:alert(1))')).not.toContain('javascript:')
  })

  it('adds heading ids matching extractToc slugs (for TOC anchors)', () => {
    const md = '## Hello World\n\n### Foo Bar'
    const html = renderMarkdown(md)
    expect(html).toContain('id="hello-world"')
    expect(html).toContain('id="foo-bar"')
    expect(extractToc(md).map((t) => t.slug)).toEqual(['hello-world', 'foo-bar'])
  })
})

describe('extractToc', () => {
  it('lists h2/h3 headings with slugs in order', () => {
    const toc = extractToc('## A\n\n### B\n\n## C')
    expect(toc.map((t) => t.text)).toEqual(['A', 'B', 'C'])
    expect(toc[0]).toMatchObject({ depth: 2, slug: 'a' })
  })
})