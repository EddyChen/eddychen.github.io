<script setup lang="ts">
import type { TocItem } from '../lib/markdown'

defineProps<{ items: TocItem[] }>()

// hash 路由下裸 #slug 锚点会被 vue-router 当成路径跳转（白屏）；改为阻止默认 + 滚动到标题。
// 用户偏好减少动效时改瞬时滚动。
function jump(slug: string) {
  const el = document.getElementById(slug)
  if (!el) return
  const reduce =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' })
}
</script>

<template>
  <nav v-if="items.length" class="toc" aria-label="目录">
    <p class="toc-label">目录</p>
    <ul>
      <li v-for="item in items" :key="item.slug" :class="`depth-${item.depth}`">
        <a :href="`#${item.slug}`" @click.prevent="jump(item.slug)">{{ item.text }}</a>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
.toc-label {
  margin-bottom: 0.6rem;
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--ink-3);
}

ul {
  list-style: none;
  margin: 0;
  padding: 0 0 0 0.9rem;
  border-left: 2px solid var(--line);
}

li.depth-3 {
  padding-left: 0.9rem;
}

a {
  display: block;
  padding: 0.3rem 0;
  color: var(--ink-2);
  font-size: 0.85rem;
  line-height: 1.55;
  text-decoration: none;
  transition: color 0.15s;
}

a:hover {
  color: var(--indigo);
}
</style>