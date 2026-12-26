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
const loading = ref(true)

onMounted(async () => {
  const path = route.params.path
  try {
    note.value = await getNote(String(path))
  } catch {
    notFound.value = true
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
    <template v-else-if="note">
      <h1>{{ note.title }}</h1>
      <div class="layout">
        <TableOfContents :items="toc" />
        <MarkdownViewer :content="note.content" />
      </div>
    </template>
  </div>
</template>