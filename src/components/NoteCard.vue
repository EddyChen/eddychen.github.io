<script setup lang="ts">
import { computed } from 'vue'
import type { CatalogEntry } from '../types'

const props = defineProps<{ entry: CatalogEntry }>()

// 分类与同名标签只展示一次，避免 “dev dev” 似的重复 chip
const extraTags = computed(() => props.entry.tags.filter((t) => t !== props.entry.category))
</script>

<template>
  <RouterLink :to="`/note/${entry.path}`" class="note-card">
    <span class="date">{{ entry.date }}</span>
    <div class="card-body">
      <h3 class="title">{{ entry.title }}</h3>
      <p v-if="entry.summary" class="summary">{{ entry.summary }}</p>
      <div class="chips">
        <span class="chip chip--cat">{{ entry.category }}</span>
        <span v-for="t in extraTags" :key="t" class="chip chip--tag">{{ t }}</span>
      </div>
    </div>
  </RouterLink>
</template>

<style scoped>
/* 书目索引行：日期列 | 标题/摘要/标签——发丝线分隔，不是 SaaS 卡片 */
.note-card {
  display: grid;
  grid-template-columns: 7rem minmax(0, 1fr);
  gap: 1.4rem;
  padding: 1.05rem 0.75rem;
  margin-inline: -0.75rem;
  border-top: 1px solid var(--line);
  border-radius: 8px;
  text-decoration: none;
  color: inherit;
  transition: background-color 0.15s;
}

.note-card:hover {
  background: var(--wash);
}

.note-card:hover .title {
  color: var(--indigo);
}

.date {
  padding-top: 0.25rem;
  color: var(--ink-3);
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
}

.title {
  font-family: var(--font-serif);
  font-size: 1.18rem;
  font-weight: 600;
  line-height: 1.45;
  color: var(--ink);
  transition: color 0.15s;
}

.summary {
  margin-top: 0.3rem;
  color: var(--ink-2);
  font-size: 0.92rem;
  line-height: 1.65;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.chips {
  margin-top: 0.55rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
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

@media (max-width: 34rem) {
  .note-card {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.3rem;
  }
  .date {
    padding-top: 0;
  }
}
</style>