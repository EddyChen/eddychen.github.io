<script setup lang="ts">
const query = defineModel<string>('query', { default: '' })
</script>

<template>
  <div class="search-box">
    <svg class="search-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="9" cy="9" r="6" stroke="currentColor" stroke-width="1.6" />
      <path d="M13.5 13.5L17 17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
    </svg>
    <input type="search" v-model="query" placeholder="搜索笔记…" aria-label="搜索笔记" />
  </div>
</template>

<style scoped>
.search-box {
  position: relative;
  margin-top: 2.2rem;
}

.search-icon {
  position: absolute;
  left: 0.95rem;
  top: 50%;
  transform: translateY(-50%);
  width: 1.15rem;
  height: 1.15rem;
  color: var(--ink-3);
  pointer-events: none;
}

input[type='search'] {
  width: 100%;
  height: 3rem;
  padding: 0 1rem 0 2.9rem;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 10px;
  font-family: var(--font-sans);
  font-size: 0.98rem;
  color: var(--ink);
  transition: border-color 0.15s, box-shadow 0.15s;
  appearance: none;
}

input[type='search']::placeholder {
  color: var(--ink-3);
}

input[type='search']:focus {
  outline: none;
  border-color: var(--indigo);
  box-shadow: 0 0 0 3px rgba(62, 92, 118, 0.14);
}
</style>