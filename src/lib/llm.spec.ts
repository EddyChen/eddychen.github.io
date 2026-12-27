import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { organizeNote, LLM_MODELS } from './llm'

const URL = 'https://openrouter.ai/api/v1/chat/completions'

const okResponse = (content: string) => ({
  ok: true,
  status: 200,
  json: async () => ({ choices: [{ message: { content } }] }),
})

const errResponse = (status: number, message = 'error') => ({
  ok: false,
  status,
  json: async () => ({ error: { message } }),
})

const draft = {
  title: '银行与火锅',
  tags: ['bank', 'hotpot'],
  category: 'life',
  summary: '办卡吃火锅',
  markdown: '# 银行与火锅\n办卡吃火锅。',
}

let mockFetch: ReturnType<typeof vi.fn>

beforeEach(() => {
  mockFetch = vi.fn()
  vi.stubGlobal('fetch', mockFetch)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('organizeNote', () => {
  it('POSTs to OpenRouter with primary model, json_object format and max_tokens 4000', async () => {
    mockFetch.mockResolvedValue(okResponse(JSON.stringify(draft)))
    await organizeNote('原文', 'test-key')
    expect(mockFetch).toHaveBeenCalledTimes(1)
    const [url, init] = mockFetch.mock.calls[0]
    expect(url).toBe(URL)
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe('Bearer test-key')
    expect(init.headers['X-Title']).toBe('月下爲君')
    const body = JSON.parse(init.body)
    expect(body.model).toBe(LLM_MODELS[0])
    expect(body.response_format).toEqual({ type: 'json_object' })
    expect(body.max_tokens).toBe(4000)
    expect(body.messages).toEqual([
      { role: 'system', content: expect.any(String) },
      { role: 'user', content: '原文' },
    ])
  })

  it('parses a valid JSON draft', async () => {
    mockFetch.mockResolvedValue(okResponse(JSON.stringify(draft)))
    await expect(organizeNote('原文', 'test-key')).resolves.toEqual(draft)
  })

  it('strips code fences and surrounding prose before parsing', async () => {
    const content = '```json\n' + JSON.stringify(draft) + '\n```前缀废话'
    mockFetch.mockResolvedValue(okResponse(content))
    await expect(organizeNote('原文', 'test-key')).resolves.toEqual(draft)
  })

  it('falls back to the second model on 429', async () => {
    mockFetch
      .mockResolvedValueOnce(errResponse(429, 'rate limited'))
      .mockResolvedValueOnce(okResponse(JSON.stringify(draft)))
    await expect(organizeNote('原文', 'test-key')).resolves.toEqual(draft)
    expect(mockFetch).toHaveBeenCalledTimes(2)
    const secondBody = JSON.parse(mockFetch.mock.calls[1][1].body)
    expect(secondBody.model).toBe(LLM_MODELS[1])
  })

  it('throws pool-busy message when all models fail', async () => {
    mockFetch.mockResolvedValue(errResponse(429, 'rate limited'))
    await expect(organizeNote('原文', 'test-key')).rejects.toThrow(/繁忙|稍后重试/)
  })

  it('throws key-invalid message on 401 without retrying', async () => {
    mockFetch.mockResolvedValue(errResponse(401, 'invalid key'))
    await expect(organizeNote('原文', 'test-key')).rejects.toThrow(/API Key|key/i)
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })

  it('normalizes out-of-range category to dev, truncates tags to 5, falls back missing title', async () => {
    const raw = '一二三四五六七八九十一二三四五六七八'
    const bad = {
      tags: ['a', 'b', 'c', 'd', 'e', 'f'],
      category: 'other',
      summary: 'S',
      markdown: 'M',
    }
    mockFetch.mockResolvedValue(okResponse(JSON.stringify(bad)))
    const result = await organizeNote(raw, 'test-key')
    expect(result.category).toBe('dev')
    expect(result.tags).toHaveLength(5)
    expect(result.title).toBe(raw.slice(0, 16))
  })

  it('throws parse error when markdown missing or empty', async () => {
    mockFetch.mockResolvedValue(okResponse('{"title":"T"}'))
    await expect(organizeNote('原文', 'test-key')).rejects.toThrow(/解析|重试/)
  })

  it('surfaces a timeout message when requests abort', async () => {
    mockFetch.mockRejectedValue(
      Object.assign(new Error('The operation was aborted'), { name: 'AbortError' }),
    )
    await expect(organizeNote('原文', 'test-key')).rejects.toThrow(/超时/)
  })

  it('surfaces a connection message when fetch fails at network level', async () => {
    mockFetch.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(organizeNote('原文', 'test-key')).rejects.toThrow(/无法连接/)
  })
})