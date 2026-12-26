<script setup lang="ts">
import type { TocItem } from '../lib/markdown'

defineProps<{ items: TocItem[] }>()

// hash 路由下裸 #slug 锚点会被 vue-router 当成路径跳转（白屏）；改为阻止默认 + 滚动到标题。
function jump(slug: string) {
  const el = document.getElementById(slug)
  if (el) el.scrollIntoView({ behavior: 'smooth' })
}
</script>

<template>
  <nav class="toc">
    <ul>
      <li v-for="item in items" :key="item.slug" :class="`depth-${item.depth}`">
        <a :href="`#${item.slug}`" @click.prevent="jump(item.slug)">{{ item.text }}</a>
      </li>
    </ul>
  </nav>
</template>