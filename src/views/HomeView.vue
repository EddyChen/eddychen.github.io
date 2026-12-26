<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useNotes } from '../stores/notes'
import { searchNotes } from '../lib/search'
import NoteCard from '../components/NoteCard.vue'
import SearchBox from '../components/SearchBox.vue'

const { catalog, recent, loadCatalog, error } = useNotes()
const query = ref('')
// 简介链接默认指向 notes 仓库（可配置为后续细化）
const repoUrl = 'https://github.com/EddyChen/notes'

onMounted(() => {
  loadCatalog()
})

// 有搜索词→元数据检索；否则→最近 5 篇
const displayed = computed(() => {
  const q = query.value.trim()
  if (q) {
    return searchNotes(catalog.value, q)
  }
  return recent(5)
})
</script>

<template>
  <div class="home-view">
    <header class="intro">
      <div class="avatar" aria-hidden="true">🌙</div>
      <h1 class="name">月下爲君</h1>
      <p class="bio">个人知识库 · 随手记</p>
      <a class="repo-link" :href="repoUrl" target="_blank" rel="noopener">仓库地址</a>
    </header>

    <p v-if="error" class="error-banner">笔记加载失败：{{ error }}。请检查 <RouterLink to="/settings">设置</RouterLink>。</p>

    <SearchBox v-model:query="query" />

    <nav class="categories">
      <RouterLink to="/notes?category=dev">dev</RouterLink>
      <RouterLink to="/notes?category=life">life</RouterLink>
      <RouterLink to="/notes?category=tools">tools</RouterLink>
    </nav>

    <section class="recent">
      <h2>最近笔记</h2>
      <div v-if="displayed.length" class="cards">
        <NoteCard v-for="entry in displayed" :key="entry.path" :entry="entry" />
      </div>
      <p v-else-if="!error" class="empty">还没有笔记，去「随手记」写一篇吧。</p>
    </section>
  </div>
</template>