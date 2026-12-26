import { load } from 'js-yaml'
import type { Frontmatter } from '../types'

// 首个 --- 到下一个 --- 的 frontmatter 块；块后剩余即正文。
const FM_RE = /^---\r?\n([\s\S]*?)\r?\n---([\s\S]*)$/

function emptyFrontmatter(): Frontmatter {
  return { title: '', date: '', tags: [], summary: '' }
}

// js-yaml 默认会把 `2026-12-26` 解析成 Date（UTC 午夜）；统一归一成字符串，
// 保证 date 字段始终是 'YYYY-MM-DD' 形态的 string。
function toStr(v: unknown): string {
  if (v == null) return ''
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  return String(v)
}

export function parseFrontmatter(raw: string): { frontmatter: Frontmatter; content: string } {
  const m = FM_RE.exec(raw)
  if (!m) return { frontmatter: emptyFrontmatter(), content: raw }

  const content = m[2]

  let data: unknown
  try {
    data = load(m[1])
  } catch {
    // 畸形 YAML：返回默认 frontmatter，不抛错。
    return { frontmatter: emptyFrontmatter(), content }
  }

  if (data == null || typeof data !== 'object' || Array.isArray(data)) {
    return { frontmatter: emptyFrontmatter(), content }
  }

  const obj = data as Record<string, unknown>
  const tags = Array.isArray(obj.tags) ? obj.tags.map(toStr) : []

  return {
    frontmatter: {
      title: toStr(obj.title),
      date: toStr(obj.date),
      tags,
      summary: toStr(obj.summary),
    },
    content,
  }
}