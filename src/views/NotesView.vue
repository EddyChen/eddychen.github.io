<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useNotes } from '../stores/notes'
import NoteCard from '../components/NoteCard.vue'

const route = useRoute()
const { byCategory, byTag, catalog, error, loadCatalog } = useNotes()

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

// I-2：直达/刷新时 catalog 为空则加载（否则列表恒空）
onMounted(() => {
  if (!catalog.value.length) loadCatalog()
})
</script>

<template>
  <div class="notes-view">
    <h1>笔记</h1>
    <p v-if="error" class="error-banner">笔记加载失败：{{ error }}。请检查 <RouterLink to="/settings">设置</RouterLink>。</p>
    <div v-if="entries.length" class="cards">
      <NoteCard v-for="e in entries" :key="e.path" :entry="e" />
    </div>
    <p v-else-if="!error" class="empty">没有匹配的笔记。</p>
  </div>
</template>