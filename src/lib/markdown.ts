import MarkdownIt from 'markdown-it'
import anchor from 'markdown-it-anchor'
import hljs from 'highlight.js'
import DOMPurify from 'dompurify'

// slug 规则：小写、去标签与标点、空格转 -。导出供任务 10 的 markdown-it-anchor
// 复用，保证渲染标题 id 与 TOC 锚点一一对应。
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/<[^>]*>/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

const md = new MarkdownIt({
  html: true, // 允许笔记内 HTML；输出仍必须过 DOMPurify 消毒
  highlight: (str: string, lang: string): string => {
    if (lang && hljs.getLanguage(lang)) {
      try {
        return hljs.highlight(str, { language: lang }).value
      } catch {
        return escapeHtml(str)
      }
    }
    return escapeHtml(str)
  },
})

// markdown-it 默认 validateLink 会把 javascript: 链接降级为纯文本（子串残留输出），
// 使 DOMPurify 没机会剥 href。改为放行、由始终执行的 DOMPurify 统一消毒危险协议
// （规格 Review Focus #4："被 DOMPurify 清除，绝不执行"）。
md.validateLink = () => true

// 给标题加 id（复用与 extractToc 共享的 slugify），保证 TOC 的 #slug 锚点对应标题 id。
md.use(anchor, { slugify })

export function renderMarkdown(text: string): string {
  return DOMPurify.sanitize(md.render(text))
}

export interface TocItem {
  depth: number
  text: string
  slug: string
}

// 扫描 ##/### 标题（h1 通常是页面标题，不入目录）。
export function extractToc(text: string): TocItem[] {
  const toc: TocItem[] = []
  const re = /^(#{2,3})\s+(.+)$/gm
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    const depth = m[1].length
    const t = m[2].trim()
    toc.push({ depth, text: t, slug: slugify(t) })
  }
  return toc
}