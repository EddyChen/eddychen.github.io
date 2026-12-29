export interface NoteDraft {
  title: string
  tags: string[]
  category: string // 'dev' | 'life' | 'tools'
  summary: string
  markdown: string
}

// GLM（~z-ai/glm-latest:free）2026-12-27 摘除：上游共享池全天 429；池恢复且需要时再改回
export const LLM_MODELS: readonly string[] = ['nvidia/nemotron-3.5-lightning:free']

const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions'
// HTTP 头值必须 ISO-8859-1：此处若用中文站名，浏览器会在请求发出前抛 TypeError
// （2026-12-27 实测 "String contains non ISO-8859-1 code point"），前端曾误报为「无法连接」
const APP_TITLE = 'eddychen-notes'
const TIMEOUT_MS = 90_000
const CATEGORIES = ['dev', 'life', 'tools']
const PARSE_MSG = '整理结果解析失败，请重试'
const POOL_MSG = '免费模型池繁忙，请稍后重试'
const TIMEOUT_MSG = '模型响应超时，请稍后重试'
const CONN_MSG = '无法连接 OpenRouter，请检查网络'

const SYSTEM_PROMPT = `你是一名笔记整理助手。用户会给你一段口语化的原始记录（可能来自语音输入，含错字与冗余）。请将其整理为一篇结构化中文笔记，只输出一个 JSON 对象，不要输出任何其他文字或代码围栏标记：
{"title": "笔记标题（不超过 20 字）", "tags": ["3-5 个简短标签"], "category": "dev|life|tools 三选一", "summary": "一句话摘要（不超过 50 字）", "markdown": "整理后的 Markdown 正文"}
要求：markdown 保留原始信息的全部要点，可用小标题、列表分段；修正明显的语音转写错字；不要编造原文没有的事实。`

/** 致命错误：直接抛出，不再回退（key 无效、其他 4xx） */
class LlmFatalError extends Error {}

/** 可回退错误：换下一个模型；finalMessage 是回退链耗尽时透出的用户侧归因文案 */
class LlmRetryableError extends Error {
  constructor(
    message: string,
    readonly finalMessage: string,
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
        max_tokens: 4000,
      }),
      signal: controller.signal,
    })
  } catch (e) {
    // 超时（AbortController）与连接失败分开归因，避免误报为「池繁忙」
    console.error('[llm] OpenRouter 请求失败:', e)
    const aborted = e instanceof Error && e.name === 'AbortError'
    throw new LlmRetryableError('网络错误', aborted ? TIMEOUT_MSG : CONN_MSG)
  } finally {
    clearTimeout(timer)
  }

  if (!res.ok) {
    if (res.status === 401) throw new LlmFatalError('OpenRouter API Key 无效，请到设置页检查')
    if (res.status === 429 || res.status >= 500) throw new LlmRetryableError(`HTTP ${res.status}`, POOL_MSG)
    throw new LlmFatalError(`OpenRouter 请求失败（HTTP ${res.status}）`)
  }

  let data: unknown
  try {
    data = await res.json()
  } catch {
    throw new LlmRetryableError(PARSE_MSG, PARSE_MSG)
  }
  const content = (data as { choices?: Array<{ message?: { content?: unknown } }> })
    ?.choices?.[0]?.message?.content
  if (typeof content !== 'string') throw new LlmRetryableError(PARSE_MSG, PARSE_MSG)

  // 剥代码围栏，截取首个 { 到末个 } 再解析
  const stripped = content.replace(/```[a-zA-Z]*\n?/g, '')
  const start = stripped.indexOf('{')
  const end = stripped.lastIndexOf('}')
  if (start === -1 || end <= start) throw new LlmRetryableError(PARSE_MSG, PARSE_MSG)
  let parsed: unknown
  try {
    parsed = JSON.parse(stripped.slice(start, end + 1))
  } catch {
    throw new LlmRetryableError(PARSE_MSG, PARSE_MSG)
  }
  return normalize(parsed, raw)
}

function normalize(parsed: unknown, raw: string): NoteDraft {
  if (typeof parsed !== 'object' || parsed === null) throw new LlmRetryableError(PARSE_MSG, PARSE_MSG)
  const o = parsed as Record<string, unknown>
  const markdown = typeof o.markdown === 'string' ? o.markdown.trim() : ''
  if (!markdown) throw new LlmRetryableError(PARSE_MSG, PARSE_MSG)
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
  // 用户粘贴的 key 若混入中文/全角字符，fetch 会在发出前抛同类 TypeError——先拦下给明确提示
  if (/[^\x00-\xFF]/.test(apiKey)) {
    throw new LlmFatalError('OpenRouter API Key 含非法字符（可能混入中文或全角字符），请到设置页重新输入')
  }
  let lastRetryable: LlmRetryableError | null = null
  for (const model of LLM_MODELS) {
    try {
      return await callModel(model, raw, apiKey)
    } catch (e) {
      if (e instanceof LlmFatalError) throw e
      lastRetryable = e instanceof LlmRetryableError ? e : new LlmRetryableError(String(e), POOL_MSG)
    }
  }
  // 透出最后一个可回退失败的具体归因（超时/连接/池繁忙/解析），而非笼统提示
  throw new Error(lastRetryable?.finalMessage ?? POOL_MSG)
}