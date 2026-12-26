<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useNotes } from '../stores/notes'
import { extractToc } from '../lib/markdown'
import MarkdownViewer from '../components/MarkdownViewer.vue'
import TableOfContents from '../components/TableOfContents.vue'
import type { Note } from '../types'

const route = useRoute()
const { getNote } = useNotes()
const note = ref<Note | null>(null)
const notFound = ref(false)
const error = ref<string | null>(null)
const loading = ref(true)

onMounted(async () => {
  const path = route.params.path
  try {
    note.value = await getNote(String(path))
  } catch (e) {
    // I-9：404 → 未找到；其余失败（限流/鉴权/网络）→ 显示消息 + 重试/设置提示，不误报“未找到”
    const status = (e as { status?: number })?.status
    if (status === 404) {
      notFound.value = true
    } else {
      error.value = e instanceof Error ? e.message : String(e)
    }
  } finally {
    loading.value = false
  }
})

const toc = computed(() => (note.value ? extractToc(note.value.content) : []))
</script>

<template>
  <div class="note-view">
    <p v-if="loading">加载中…</p>
    <p v-else-if="notFound" class="not-found">未找到该笔记。</p>
    <p v-else-if="error" class="error">加载失败：{{ error }}。请稍后再试，或检查 <RouterLink to="/settings">设置</RouterLink> 中的 token。</p>
    <template v-else-if="note">
      <h1>{{ note.title }}</h1>
      <div class="layout">
        <TableOfContents :items="toc" />
        <MarkdownViewer :content="note.content" />
      </div>
    </template>
  </div>
</template>