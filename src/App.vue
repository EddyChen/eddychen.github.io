<template>
  <div class="app-shell">
    <nav class="topnav">
      <div class="topnav-inner">
        <RouterLink to="/" class="brand">
          <span class="seal seal--nav" aria-hidden="true">月</span>
          <span class="brand-name">月下爲君</span>
        </RouterLink>
        <div class="nav-links">
          <RouterLink to="/">首页</RouterLink>
          <RouterLink to="/notes">笔记</RouterLink>
          <RouterLink to="/write">随手记</RouterLink>
          <RouterLink to="/settings">设置</RouterLink>
        </div>
      </div>
    </nav>
    <main class="main">
      <router-view />
    </main>
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.topnav {
  position: sticky;
  top: 0;
  z-index: 20;
  background: var(--paper);
  border-bottom: 1px solid var(--line);
}

.topnav-inner {
  max-width: var(--measure-wide);
  margin: 0 auto;
  padding: 0 1.25rem;
  height: var(--nav-h);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  text-decoration: none;
  color: var(--ink);
}

.brand-name {
  font-family: var(--font-serif);
  font-weight: 600;
  font-size: 1rem;
  letter-spacing: 0.06em;
  transition: color 0.15s;
}

.brand:hover .brand-name {
  color: var(--indigo-deep);
}

.nav-links {
  display: flex;
  align-items: center;
  gap: 0.15rem;
}

.nav-links a {
  padding: 0.7rem 0.75rem;
  border-radius: 6px;
  text-decoration: none;
  color: var(--ink-2);
  font-size: 0.92rem;
  transition: color 0.15s, background-color 0.15s;
}

.nav-links a:hover {
  color: var(--ink);
  background: var(--wash);
}

.nav-links a.router-link-active {
  color: var(--indigo);
  font-weight: 600;
  text-decoration: underline;
  text-decoration-thickness: 2px;
  text-underline-offset: 0.4rem;
  text-decoration-color: var(--indigo);
}

.main {
  flex: 1;
}

@media (max-width: 30rem) {
  .brand-name {
    display: none;
  }
  .nav-links a {
    padding: 0.7rem 0.45rem;
    font-size: 0.88rem;
  }
}
</style>