<script setup lang="ts">
import type { CatalogEntry } from '../types'

defineProps<{ entry: CatalogEntry }>()
</script>

<template>
  <RouterLink :to="`/note/${entry.path}`" class="note-card">
    <h3 class="title">{{ entry.title }}</h3>
    <span class="date">{{ entry.date }}</span>
    <span class="category">{{ entry.category }}</span>
 <p class="summary">{{ entry.summary }}</p>
  </RouterLink>
</template>