<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useNotes } from '../stores/notes'
import { searchNotes } from '../lib/search'
import NoteCard from '../components/NoteCard.vue'
import SearchBox from '../components/SearchBox.vue'

const { catalog, recent, loadCatalog, error, loading } = useNotes()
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
    <header class="masthead">
      <div class="masthead-text">
        <h1 class="name">月下爲君</h1>
        <p class="bio">把值得留下的，随手记下来。</p>
        <a class="repo-link" :href="repoUrl" target="_blank" rel="noopener">笔记仓库</a>
      </div>
      <span class="seal seal--mast" aria-hidden="true">
        <i>月</i><i>下</i><i>爲</i><i>君</i>
      </span>
    </header>

    <p v-if="error" class="error-banner">笔记加载失败：{{ error }}。请检查 <RouterLink to="/settings">设置</RouterLink>。</p>

    <SearchBox v-model:query="query" />

    <nav class="categories" aria-label="分类">
      <RouterLink to="/notes?category=dev">dev</RouterLink>
      <RouterLink to="/notes?category=life">life</RouterLink>
      <RouterLink to="/notes?category=tools">tools</RouterLink>
    </nav>

    <section class="recent">
      <h2>最近笔记</h2>
      <div v-if="displayed.length" class="cards">
        <NoteCard v-for="entry in displayed" :key="entry.path" :entry="entry" />
      </div>
      <p v-else-if="!error && !loading" class="empty">还没有笔记，去「随手记」写一篇吧。</p>
    </section>
  </div>
</template>

<style scoped>
.home-view {
  max-width: var(--measure-wide);
  margin: 0 auto;
  padding: 3.5rem 1.25rem 5rem;
}

/* 落款式刊头：宋体大字 + 右下方朱砂印章（全站唯一的编排动效：盖章） */
.masthead {
  display: flex;
  align-items: flex-end;
  gap: 1.4rem;
}

.masthead-text {
  animation: rise 0.5s ease-out both;
}

.name {
  font-family: var(--font-serif);
  font-size: clamp(2.6rem, 7vw, 3.6rem);
  font-weight: 600;
  letter-spacing: 0.08em;
  line-height: 1.2;
  color: var(--ink);
}

.bio {
  margin-top: 0.9rem;
  color: var(--ink-2);
  font-size: 1.02rem;
}

.repo-link {
  display: inline-block;
  margin-top: 0.7rem;
  color: var(--indigo);
  font-size: 0.9rem;
  text-decoration: underline;
  text-underline-offset: 4px;
  text-decoration-color: #a8b6c2;
  transition: color 0.15s, text-decoration-color 0.15s;
}

.repo-link:hover {
  color: var(--indigo-deep);
  text-decoration-color: var(--indigo-deep);
}

.seal--mast {
  width: 4.6rem;
  height: 4.6rem;
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  place-items: center;
  gap: 0.05rem;
  padding: 0.5rem;
  border-radius: 8px;
  font-size: 1.45rem;
  line-height: 1;
  margin-bottom: 0.3rem;
  transform: rotate(-3deg);
  animation: stamp 0.35s cubic-bezier(0.2, 1.3, 0.4, 1) 0.4s both;
}

.seal--mast i {
  font-style: normal;
}

@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@keyframes stamp {
  from {
    opacity: 0;
    transform: rotate(-9deg) scale(1.45);
  }
  to {
    opacity: 1;
    transform: rotate(-3deg) scale(1);
  }
}

.home-view > .error-banner {
  margin-top: 2rem;
}

.categories {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  margin-top: 1.9rem;
}

.categories a {
  padding: 0.45rem 0.8rem;
  border-radius: 6px;
  color: var(--ink-2);
  font-size: 0.9rem;
  text-decoration: none;
  transition: color 0.15s, background-color 0.15s;
}

.categories a:hover {
  color: var(--indigo-deep);
  background: var(--indigo-wash);
}

.recent {
  margin-top: 2.6rem;
}

.recent h2 {
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--ink-2);
  letter-spacing: 0.02em;
  margin-bottom: 0.4rem;
}

.cards {
  border-bottom: 1px solid var(--line);
}

@media (max-width: 34rem) {
  .home-view {
    padding-top: 2.5rem;
  }
  .seal--mast {
    width: 3.6rem;
    height: 3.6rem;
    font-size: 1.1rem;
    padding: 0.35rem;
  }
}
</style>