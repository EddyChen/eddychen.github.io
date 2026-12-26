<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useNotes } from '../stores/notes'
import NoteCard from '../components/NoteCard.vue'

const route = useRoute()
const { byCategory, byTag, catalog } = useNotes()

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
</script>

<template>
  <div class="notes-view">
    <h1>笔记</h1>
    <div v-if="entries.length" class="cards">
      <NoteCard v-for="e in entries" :key="e.path" :entry="e" />
    </div>
    <p v-else class="empty">没有匹配的笔记。</p>
  </div>
</template>