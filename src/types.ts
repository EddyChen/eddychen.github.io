export interface Frontmatter {
  title: string
  date: string
  tags: string[]
  summary: string
}

export interface CatalogEntry extends Frontmatter {
  category: string
  path: string
}

export interface Note extends CatalogEntry {
  content: string
  raw: string
}

export interface TreeEntry {
  path: string
  type: 'blob' | 'tree'
  sha: string
}