export interface NoteDraft {
  title: string
  tags: string[]
  category: string // 'dev' | 'life' | 'tools'
  summary: string
  markdown: string
}

export const LLM_MODELS: readonly string[] = [
  '~z-ai/glm-latest:free',
  'nvidia/nemotron-3.5-lightning:free',
]

const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions'
const APP_TITLE = '月下爲君'
const TIMEOUT_MS = 60_000
const CATEGORIES = ['dev', 'life', 'tools']
const PARSE_MSG = '整理结果解析失败，请重试'

const SYSTEM_PROMPT = `你是一名笔记整理助手。用户会给你一段口语化的原始记录（可能来自语音输入，含错字与冗余）。请将其整理为一篇结构化中文笔记，只输出一个 JSON 对象，不要输出任何其他文字或代码围栏标记：
{"title": "笔记标题（不超过 20 字）", "tags": ["3-5 个简短标签"], "category": "dev|life|tools 三选一", "summary": "一句话摘要（不超过 50 字）", "markdown": "整理后的 Markdown 正文"}
要求：markdown 保留原始信息的全部要点，可用小标题、列表分段；修正明显的语音转写错字；不要编造原文没有的事实。`

/** 致命错误：直接抛出，不再回退（key 无效、其他 4xx） */
class LlmFatalError extends Error {}

/** 可回退错误：换下一个模型；parseFailure 标记解析类失败，全部失败时优先透出 */
class LlmRetryableError extends Error {
  constructor(
    message: string,
    readonly parseFailure: boolean,
  ) {
    super(message)
  }
}

async function callModel(model: string, raw: string, apiKey: string): Promise<NoteDraft> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'X-Title': APP_TITLE,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: raw },
        ],
        response_format: { type: 'json_object' },
        max_tokens: 2500,
      }),
      signal: controller.signal,
    })
  } catch {
    // 网络错误 / 超时（AbortController）→ 进回退
    throw new LlmRetryableError('网络错误', false)
  } finally {
    clearTimeout(timer)
  }

  if (!res.ok) {
    if (res.status === 401) throw new LlmFatalError('OpenRouter API Key 无效，请到设置页检查')
    if (res.status === 429 || res.status >= 500) throw new LlmRetryableError(`HTTP ${res.status}`, false)
    throw new LlmFatalError(`OpenRouter 请求失败（HTTP ${res.status}）`)
  }

  let data: unknown
  try {
    data = await res.json()
  } catch {
    throw new LlmRetryableError(PARSE_MSG, true)
  }
  const content = (data as { choices?: Array<{ message?: { content?: unknown } }> })
    ?.choices?.[0]?.message?.content
  if (typeof content !== 'string') throw new LlmRetryableError(PARSE_MSG, true)

  // 剥代码围栏，截取首个 { 到末个 } 再解析
  const stripped = content.replace(/```[a-zA-Z]*\n?/g, '')
  const start = stripped.indexOf('{')
  const end = stripped.lastIndexOf('}')
  if (start === -1 || end <= start) throw new LlmRetryableError(PARSE_MSG, true)
  let parsed: unknown
  try {
    parsed = JSON.parse(stripped.slice(start, end + 1))
  } catch {
    throw new LlmRetryableError(PARSE_MSG, true)
  }
  return normalize(parsed, raw)
}

function normalize(parsed: unknown, raw: string): NoteDraft {
  if (typeof parsed !== 'object' || parsed === null) throw new LlmRetryableError(PARSE_MSG, true)
  const o = parsed as Record<string, unknown>
  const markdown = typeof o.markdown === 'string' ? o.markdown.trim() : ''
  if (!markdown) throw new LlmRetryableError(PARSE_MSG, true)
  const rawTitle = typeof o.title === 'string' ? o.title.trim() : ''
  const title = rawTitle || raw.slice(0, 16) || '未命名'
  const tags = Array.isArray(o.tags)
    ? o.tags
        .filter((t): t is string => typeof t === 'string' && t.trim() !== '')
        .map((t) => t.trim())
        .slice(0, 5)
    : []
  const category =
    typeof o.category === 'string' && CATEGORIES.includes(o.category) ? o.category : 'dev'
  const summary = typeof o.summary === 'string' ? o.summary : ''
  return { title, tags, category, summary, markdown }
}

export async function organizeNote(raw: string, apiKey: string): Promise<NoteDraft> {
  let lastRetryable: LlmRetryableError | null = null
  for (const model of LLM_MODELS) {
    try {
      return await callModel(model, raw, apiKey)
    } catch (e) {
      if (e instanceof LlmFatalError) throw e
      lastRetryable = e instanceof LlmRetryableError ? e : new LlmRetryableError(String(e), false)
    }
  }
  // 解析类失败比「池繁忙」更有信息量，优先透出
  if (lastRetryable?.parseFailure) throw lastRetryable
  throw new Error('免费模型池繁忙，请稍后重试')
}