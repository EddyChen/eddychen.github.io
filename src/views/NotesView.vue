<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useNotes } from '../stores/notes'
import NoteCard from '../components/NoteCard.vue'

const route = useRoute()
const { byCategory, byTag, catalog, error, loadCatalog, loading } = useNotes()

const entries = computed(() => {
  const cat = route.query.category
  const tag = route.query.tag
  if (typeof cat === 'string' && cat) {
    return byCategory(cat)
  }
  if (typeof tag === 'string' && tag) {
    return byTag(tag)
  }
  return catalog.value
})

// 当前筛选语境（来自路由 query），附清除入口
const filterLabel = computed(() => {
  const cat = route.query.category
  const tag = route.query.tag
  if (typeof cat === 'string' && cat) return `分类：${cat}`
  if (typeof tag === 'string' && tag) return `标签：${tag}`
  return ''
})

// I-2：直达/刷新时 catalog 为空则加载（否则列表恒空）
onMounted(() => {
  if (!catalog.value.length) loadCatalog()
})
</script>

<template>
  <div class="notes-view">
    <h1>笔记</h1>
    <p v-if="filterLabel" class="filter-context">
      {{ filterLabel }}
      <RouterLink to="/notes">查看全部</RouterLink>
    </p>
    <p v-if="error" class="error-banner">笔记加载失败：{{ error }}。请检查 <RouterLink to="/settings">设置</RouterLink>。</p>
    <div v-if="entries.length" class="cards">
      <NoteCard v-for="e in entries" :key="e.path" :entry="e" />
    </div>
    <p v-else-if="!error && !loading" class="empty">没有匹配的笔记。</p>
  </div>
</template>

<style scoped>
.notes-view {
  max-width: var(--measure-wide);
  margin: 0 auto;
  padding: 3rem 1.25rem 5rem;
}

h1 {
  font-family: var(--font-serif);
  font-size: 1.8rem;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.filter-context {
  margin-top: 0.7rem;
  color: var(--ink-2);
  font-size: 0.92rem;
}

.filter-context a {
  margin-left: 0.8rem;
  color: var(--indigo);
  text-decoration: underline;
  text-underline-offset: 3px;
  text-decoration-color: #a8b6c2;
  transition: color 0.15s;
}

.filter-context a:hover {
  color: var(--indigo-deep);
}

.notes-view > .error-banner {
  margin-top: 1.6rem;
}

.cards {
  margin-top: 1.8rem;
  border-bottom: 1px solid var(--line);
}
</style>