<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useNotes } from '../stores/notes'
import { useAuth } from '../stores/auth'
import { renderMarkdown } from '../lib/markdown'
import { organizeNote } from '../lib/llm'

const router = useRouter()
const { saveNote } = useNotes()
const { token, getLlmToken } = useAuth()

const stage = ref<'raw' | 'edit'>('raw')
const raw = ref('')
const title = ref('')
const tagsInput = ref('')
const category = ref('dev')
const summary = ref('')
const markdown = ref('')
const saving = ref(false)
const error = ref<string | null>(null)
const organizeError = ref<string | null>(null)
const success = ref(false)

// 逗号分隔 → 标签数组
const tags = computed(() =>
  tagsInput.value
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean),
)
// 实时预览（computed 即时渲染；防抖留作长文优化——见裁决）
const preview = computed(() => renderMarkdown(markdown.value))

const hasLlmKey = computed(() => !!getLlmToken())

async function onOrganize() {
  const key = getLlmToken()
  if (!key) return // 设置页提示行已显示，不发请求
  if (!raw.value.trim()) return // 防御：手写模式下无原文，不发空请求
  saving.value = true
  error.value = null
  organizeError.value = null
  success.value = false
  try {
    const draft = await organizeNote(raw.value, key)
    title.value = draft.title
    tagsInput.value = draft.tags.join(', ')
    category.value = draft.category
    summary.value = draft.summary
    markdown.value = draft.markdown
    stage.value = 'edit'
  } catch (e) {
    // 池繁忙 / key 无效 / 解析失败的 message 一并显示，原文保留在 #raw
    organizeError.value = e instanceof Error ? e.message : String(e)
  } finally {
    saving.value = false
  }
}

function backToRaw() {
  error.value = null
  success.value = false
  stage.value = 'raw'
}

async function onSave() {
  saving.value = true
  error.value = null
  success.value = false
  try {
    await saveNote({
      title: title.value,
      tags: tags.value,
      category: category.value,
      summary: summary.value,
      markdown: markdown.value,
    })
    success.value = true
    router.push('/')
  } catch (e) {
    // 速率限制 / 冲突 / 网络错误的 message 一并显示（审查重点 3）
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="write-view">
    <p v-if="!token" class="need-auth">
      请先在 <RouterLink to="/settings">设置</RouterLink> 页配置 GitHub PAT。
    </p>
    <template v-else>
      <h1>随手记</h1>
      <div class="write-grid">
        <div v-if="stage === 'raw'" class="raw-stage">
          <textarea
            id="raw"
            v-model="raw"
            autofocus
            rows="12"
            placeholder="说点什么，或随便打一段…（可用输入法语音键）"
          ></textarea>
          <p v-if="!hasLlmKey" class="need-auth">
            请先在 <RouterLink to="/settings">设置</RouterLink> 页配置 OpenRouter API Key。
          </p>
          <div class="raw-actions">
            <button class="organize" type="button" :disabled="saving || !raw.trim()" @click="onOrganize">
              {{ saving ? '整理中…' : '✨ 整理成笔记' }}
            </button>
            <a class="handwrite" @click="stage = 'edit'">手写 Markdown</a>
          </div>
          <p v-if="organizeError" class="error" role="alert">整理失败：{{ organizeError }}</p>
        </div>
        <form v-else class="editor" @submit.prevent="onSave">
          <div class="field">
            <label for="title">标题</label>
            <input id="title" v-model="title" placeholder="想一个名字" required />
          </div>
          <div class="field-row">
            <div class="field">
              <label for="tags-input">标签</label>
              <input id="tags-input" v-model="tagsInput" placeholder="逗号分隔，如 vue, 日记" />
            </div>
            <div class="field">
              <label for="category">分类</label>
              <select id="category" v-model="category">
                <option value="dev">dev</option>
                <option value="life">life</option>
                <option value="tools">tools</option>
              </select>
            </div>
          </div>
          <div class="field">
            <label for="summary">摘要</label>
            <input id="summary" v-model="summary" placeholder="一句话概括，可留空" />
          </div>
          <div class="field">
            <label for="markdown">正文</label>
            <textarea id="markdown" v-model="markdown" placeholder="用 Markdown 书写…" rows="14"></textarea>
          </div>
          <div class="editor-actions">
            <button class="save" type="button" :disabled="saving" @click="onSave">
              {{ saving ? '保存中…' : '保存' }}
            </button>
            <button class="secondary" type="button" :disabled="saving || !raw.trim()" @click="onOrganize">重新整理</button>
            <button class="secondary back-to-raw" type="button" @click="backToRaw">返回修改原文</button>
            <p v-if="success" class="success" role="status">已保存</p>
            <p v-else-if="organizeError" class="error" role="alert">整理失败：{{ organizeError }}</p>
            <p v-else-if="error" class="error" role="alert">保存失败：{{ error }}</p>
          </div>
        </form>
        <div v-if="stage === 'edit'" class="preview-pane">
          <div class="preview markdown-body" v-html="preview" />
          <p v-if="!markdown" class="preview-hint">写下的内容会实时预览在这里。</p>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.write-view {
  max-width: 66rem;
  margin: 0 auto;
  padding: 3rem 1.25rem 5rem;
}

h1 {
  margin-bottom: 1.8rem;
  font-family: var(--font-serif);
  font-size: 1.8rem;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.need-auth {
  padding: 2rem 0;
  color: var(--ink-2);
  font-size: 0.98rem;
}

.need-auth a {
  color: var(--indigo);
  text-underline-offset: 3px;
}

.write-grid {
  display: grid;
  gap: 2.5rem;
  align-items: start;
}

.editor {
  display: grid;
  gap: 1.15rem;
  align-content: start;
}

.field label {
  display: block;
  margin-bottom: 0.4rem;
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--ink-2);
}

.field input,
.field select,
.field textarea {
  width: 100%;
  padding: 0.65rem 0.85rem;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 8px;
  font-family: var(--font-sans);
  font-size: 0.95rem;
  color: var(--ink);
  transition: border-color 0.15s, box-shadow 0.15s;
}

.field input:focus,
.field select:focus,
.field textarea:focus {
  outline: none;
  border-color: var(--indigo);
  box-shadow: 0 0 0 3px rgba(62, 92, 118, 0.14);
}

.field input::placeholder,
.field textarea::placeholder {
  color: var(--ink-3);
}

.field textarea {
  font-family: var(--font-serif);
  line-height: 1.85;
  min-height: 18rem;
  resize: vertical;
}

.field-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
}

.editor-actions {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-top: 0.3rem;
}

button.save,
button.organize {
  padding: 0.6rem 1.5rem;
  background: var(--indigo);
  color: #ffffff;
  border: none;
  border-radius: 8px;
  font-size: 0.95rem;
  font-weight: 600;
  transition: background-color 0.15s;
}

button.save:hover,
button.organize:hover {
  background: var(--indigo-deep);
}

button.save:disabled,
button.organize:disabled {
  opacity: 0.55;
}

.raw-stage {
  display: grid;
  gap: 0.9rem;
  align-content: start;
}

.raw-stage .need-auth {
  padding: 0;
}

.raw-stage textarea {
  width: 100%;
  padding: 0.65rem 0.85rem;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 8px;
  font-family: var(--font-serif);
  font-size: 0.95rem;
  line-height: 1.85;
  color: var(--ink);
  min-height: 14rem;
  resize: vertical;
  transition: border-color 0.15s, box-shadow 0.15s;
}

.raw-stage textarea:focus {
  outline: none;
  border-color: var(--indigo);
  box-shadow: 0 0 0 3px rgba(62, 92, 118, 0.14);
}

.raw-stage textarea::placeholder {
  color: var(--ink-3);
}

.raw-actions {
  display: flex;
  align-items: center;
  gap: 1rem;
}

a.handwrite {
  color: var(--indigo);
  font-size: 0.92rem;
  cursor: pointer;
  text-underline-offset: 3px;
}

button.secondary {
  padding: 0.6rem 1.2rem;
  background: var(--surface);
  color: var(--ink-2);
  border: 1px solid var(--line);
  border-radius: 8px;
  font-size: 0.92rem;
  transition: color 0.15s, border-color 0.15s, background-color 0.15s;
}

button.secondary:hover {
  color: var(--indigo-deep);
  border-color: #b9c6d1;
  background: var(--indigo-wash);
}

button.secondary:disabled {
  opacity: 0.55;
}

.success {
  color: var(--indigo);
  font-size: 0.92rem;
}

.error {
  color: var(--seal);
  font-size: 0.92rem;
}

.preview-pane {
  min-width: 0;
}

.preview:empty {
  display: none;
}

.preview-hint {
  padding: 0.5rem 0;
  color: var(--ink-3);
  font-size: 0.92rem;
}

@media (min-width: 64rem) {
  .write-grid {
    grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
  }
  .preview-pane {
    position: sticky;
    top: calc(var(--nav-h) + 1.5rem);
    max-height: calc(100vh - var(--nav-h) - 3rem);
    overflow-y: auto;
    padding-left: 2.5rem;
    border-left: 1px solid var(--line);
  }
}

@media (max-width: 40rem) {
  .field-row {
    grid-template-columns: 1fr;
  }
}
</style>