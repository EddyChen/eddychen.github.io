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

// 阅读页元信息标签：与分类同名的不重复展示
const extraTags = computed(() => {
  const n = note.value
  return n ? n.tags.filter((t) => t !== n.category) : []
})
</script>

<template>
  <div class="note-view">
    <p v-if="loading" class="state">加载中…</p>
    <p v-else-if="notFound" class="state">未找到该笔记。</p>
    <p v-else-if="error" class="error-banner">
      加载失败：{{ error }}。请稍后再试，或检查 <RouterLink to="/settings">设置</RouterLink> 中的 token。
    </p>
    <article v-else-if="note" class="reader" :class="{ 'has-toc': toc.length }">
      <header class="note-head">
        <h1 class="note-title">{{ note.title }}</h1>
        <p class="note-meta">
          <span class="meta-date">{{ note.date }}</span>
          <span class="chip chip--cat">{{ note.category }}</span>
          <span v-for="t in extraTags" :key="t" class="chip chip--tag">{{ t }}</span>
        </p>
      </header>
      <div class="layout">
        <TableOfContents :items="toc" />
        <MarkdownViewer :content="note.content" />
      </div>
    </article>
  </div>
</template>

<style scoped>
.note-view {
  max-width: 64rem;
  margin: 0 auto;
  padding: 3rem 1.25rem 6rem;
}

.state {
  padding: 2rem 0;
  color: var(--ink-3);
  font-size: 0.98rem;
}

/* 窄屏：目录在正文上方（DOM 序）；≥64rem：目录为右侧 sticky 栏 */
.reader {
  max-width: var(--measure);
  margin: 0 auto;
}

.note-title {
  font-family: var(--font-serif);
  font-size: 2.1rem;
  font-weight: 600;
  line-height: 1.35;
  letter-spacing: 0.02em;
}

.note-meta {
  margin-top: 0.9rem;
  margin-bottom: 2.4rem;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.meta-date {
  margin-right: 0.3rem;
  color: var(--ink-3);
  font-size: 0.88rem;
  font-variant-numeric: tabular-nums;
}

.chip {
  padding: 0.1rem 0.55rem;
  border-radius: 4px;
  font-size: 0.75rem;
  line-height: 1.6;
}

.chip--cat {
  background: var(--indigo-wash);
  color: var(--indigo);
}

.chip--tag {
  background: #eceee8;
  color: var(--ink-2);
}

@media (min-width: 64rem) {
  /* 仅当有目录时才启用宽容器 + 右栏网格；无目录的笔记保持居中阅读列，避免左偏留白 */
  .reader.has-toc {
    max-width: 62rem;
  }
  .reader.has-toc .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 14rem;
    gap: 3rem;
    align-items: start;
  }
  .reader.has-toc .toc {
    grid-column: 2;
    grid-row: 1;
    position: sticky;
    top: calc(var(--nav-h) + 1.5rem);
    max-height: calc(100vh - var(--nav-h) - 4rem);
    overflow-y: auto;
  }
  .reader.has-toc .markdown-body {
    grid-column: 1;
    grid-row: 1;
    min-width: 0;
  }
}
</style>