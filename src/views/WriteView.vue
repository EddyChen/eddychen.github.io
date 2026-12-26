<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useNotes } from '../stores/notes'
import { useAuth } from '../stores/auth'
import { renderMarkdown } from '../lib/markdown'

const router = useRouter()
const { saveNote } = useNotes()
const { status } = useAuth()

const title = ref('')
const tagsInput = ref('')
const category = ref('dev')
const summary = ref('')
const markdown = ref('')
const saving = ref(false)
const error = ref<string | null>(null)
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
    <template v-if="status !== 'valid'">
      <p class="need-auth">
        请先在 <RouterLink to="/settings">设置</RouterLink> 页配置 GitHub PAT。
      </p>
    </template>
    <template v-else>
      <h1>随手记</h1>
      <form class="editor" @submit.prevent="onSave">
        <input id="title" v-model="title" placeholder="标题" required />
        <input v-model="tagsInput" placeholder="标签（逗号分隔）" />
        <select v-model="category">
          <option value="dev">dev</option>
          <option value="life">life</option>
 <option value="tools">tools</option>
        </select>
        <input v-model="summary" placeholder="摘要" />
        <textarea v-model="markdown" placeholder="Markdown 正文" rows="10"></textarea>
        <button class="save" type="button" :disabled="saving" @click="onSave">
          {{ saving ? '保存中…' : '保存' }}
        </button>
      </form>
      <p v-if="success" class="success">已保存</p>
      <p v-else-if="error" class="error">保存失败：{{ error }}</p>
      <div class="preview" v-html="preview" />
    </template>
  </div>
</template>