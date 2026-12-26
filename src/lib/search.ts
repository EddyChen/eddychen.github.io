import Fuse from 'fuse.js'
import type { CatalogEntry } from '../types'

// 一期只搜元数据（title/tags/summary，读 catalog，零额外请求）。
// 二期扩展点：可选 bodies 参数（Record<path, 全文>）做全文搜索——
// 需懒加载全部 .md 建索引，本期不实现。
export function searchNotes(catalog: CatalogEntry[], query: string): CatalogEntry[] {
  const q = query.trim()
  if (!q) return catalog
  const fuse = new Fuse(catalog, {
    keys: ['title', 'tags', 'summary'],
    threshold: 0.3,
    ignoreLocation: true,
  })
  return fuse.search(q).map((r) => r.item)
}