<template>
  <div class="app-shell">
    <nav class="topnav">
      <RouterLink to="/">首页</RouterLink>
      <RouterLink to="/notes">笔记</RouterLink>
      <RouterLink to="/write">随手记</RouterLink>
      <RouterLink to="/settings">设置</RouterLink>
    </nav>
    <router-view />
  </div>
</template>