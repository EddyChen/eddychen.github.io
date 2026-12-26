<script setup lang="ts">
import type { TocItem } from '../lib/markdown'

defineProps<{ items: TocItem[] }>()
</script>

<template>
  <nav class="toc">
    <ul>
      <li v-for="item in items" :key="item.slug" :class="`depth-${item.depth}`">
        <a :href="`#${item.slug}`">{{ item.text }}</a>
      </li>
    </ul>
  </nav>
</template>