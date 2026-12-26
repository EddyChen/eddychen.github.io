<script setup lang="ts">
import { ref } from 'vue'
import { useAuth } from '../stores/auth'
import { useNotes } from '../stores/notes'

const { status, error, setToken, validate, logout, getOwner, getRepo } = useAuth()
const { rebuild, loading: rebuilding } = useNotes()
const draft = ref('')

async function onSave() {
  setToken(draft.value)
  await validate()
}
</script>

<template>
  <div class="settings-view">
    <h1>设置</h1>

    <section class="token-section">
      <label for="token">GitHub PAT</label>
      <input
        id="token"
        type="password"
        v-model="draft"
        placeholder="粘贴 Fine-grained PAT"
        autocomplete="off"
      />
      <button class="save" @click="onSave">保存并校验</button>

      <p class="status" :data-status="status">
        <span v-if="status === 'unset'">未设置 token</span>
        <span v-else-if="status === 'validating'">校验中…</span>
        <span v-else-if="status === 'valid'">✓ token 有效</span>
        <span v-else-if="status === 'invalid'" class="error">
          无效：{{ error || '校验失败' }}。请检查 token 是否过期、是否只对 notes 仓库授 Contents:Read/Write。
        </span>
      </p>
    </section>

    <section class="repo-section">
      <h2>仓库</h2>
      <p class="repo">{{ getOwner() }}/{{ getRepo() }}</p>
      <button class="logout" @click="logout">登出</button>
    </section>

    <section class="rebuild-section">
      <h2>索引</h2>
      <p>带外修改笔记后，重建索引以同步 catalog。</p>
      <button class="rebuild" :disabled="rebuilding" @click="rebuild">
        {{ rebuilding ? '重建中…' : '重建索引' }}
      </button>
    </section>
  </div>
</template>