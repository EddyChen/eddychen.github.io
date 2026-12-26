<script setup lang="ts">
const query = defineModel<string>('query', { default: '' })
</script>

<template>
  <div class="search-box">
    <input type="search" v-model="query" placeholder="搜索笔记…" />
  </div>
</template>