import { createRouter, createWebHashHistory } from 'vue-router'
import HomeView from './views/HomeView.vue'
import NotesView from './views/NotesView.vue'
import NoteView from './views/NoteView.vue'
import WriteView from './views/WriteView.vue'
import SettingsView from './views/SettingsView.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/notes', name: 'notes', component: NotesView },
    { path: '/note/:path(.*)', name: 'note', component: NoteView },
    { path: '/write', name: 'write', component: WriteView },
    { path: '/settings', name: 'settings', component: SettingsView },
    // catch-all：未知路径重定向首页，避免 TOC/手输错误路径白屏（I-7 纵深防御）。
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

export default router