<script setup lang="ts">
import { ref } from 'vue'
import { useAuth } from '../stores/auth'
import { useNotes } from '../stores/notes'

const { token, status, error, setToken, validate, logout, getOwner, getRepo, setLlmToken, clearLlmToken } = useAuth()
const { rebuild, loading: rebuilding } = useNotes()
const draft = ref('')
const llmDraft = ref('')
const llmSaved = ref(false)

async function onSave() {
  setToken(draft.value)
  await validate()
}

function onSaveLlm() {
  setLlmToken(llmDraft.value)
  llmSaved.value = true
}

function onClearLlm() {
  clearLlmToken()
  llmDraft.value = ''
  llmSaved.value = false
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
        <span v-if="status === 'unset'">{{ token ? '已存 token，尚未校验' : '未设置 token' }}</span>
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

    <section class="llm-section">
      <h2>AI 整理</h2>
      <label for="llm-key">OpenRouter API Key</label>
      <input
        id="llm-key"
        type="password"
        v-model="llmDraft"
        placeholder="粘贴 OpenRouter API Key"
        autocomplete="off"
      />
      <div class="llm-actions">
        <button class="save llm-save" @click="onSaveLlm">保存</button>
        <button class="llm-clear" @click="onClearLlm">清除</button>
        <span v-if="llmSaved" class="llm-saved" role="status">已保存</span>
      </div>
      <p class="llm-hint">仅保存在本机浏览器，不会上传到任何仓库或服务器。</p>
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

<style scoped>
.settings-view {
  max-width: 36rem;
  margin: 0 auto;
  padding: 3rem 1.25rem 5rem;
}

h1 {
  margin-bottom: 1.6rem;
  font-family: var(--font-serif);
  font-size: 1.8rem;
  font-weight: 600;
  letter-spacing: 0.04em;
}

section {
  padding: 1.7rem 0;
  border-top: 1px solid var(--line);
}

section:first-of-type {
  border-top: none;
  padding-top: 0.6rem;
}

h2 {
  margin-bottom: 0.9rem;
  font-size: 1.02rem;
  font-weight: 600;
  letter-spacing: 0.02em;
}

label[for='token'],
label[for='llm-key'] {
  display: block;
  margin-bottom: 0.4rem;
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--ink-2);
}

input[type='password'] {
  width: 100%;
  padding: 0.65rem 0.85rem;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 8px;
  font-family: var(--font-sans);
  font-size: 0.95rem;
  color: var(--ink);
  transition: border-color 0.15s, box-shadow 0.15s;
}

input[type='password']::placeholder {
  color: var(--ink-3);
}

input[type='password']:focus {
  outline: none;
  border-color: var(--indigo);
  box-shadow: 0 0 0 3px rgba(62, 92, 118, 0.14);
}

button.save {
  margin-top: 0.9rem;
  padding: 0.6rem 1.5rem;
  background: var(--indigo);
  color: #ffffff;
  border: none;
  border-radius: 8px;
  font-size: 0.95rem;
  font-weight: 600;
  transition: background-color 0.15s;
}

button.save:hover {
  background: var(--indigo-deep);
}

.status {
  margin-top: 0.8rem;
  font-size: 0.88rem;
  line-height: 1.65;
  color: var(--ink-2);
}

.status[data-status='valid'] {
  color: var(--indigo);
}

.status .error {
  color: var(--seal);
}

.repo {
  margin-bottom: 0.9rem;
  font-family: var(--font-mono);
  font-size: 0.92rem;
  color: var(--ink-2);
  overflow-wrap: anywhere;
}

.rebuild-section > p {
  margin-bottom: 0.9rem;
  font-size: 0.92rem;
  line-height: 1.65;
  color: var(--ink-2);
}

button.logout,
button.rebuild {
  padding: 0.55rem 1.2rem;
  background: var(--surface);
  color: var(--ink-2);
  border: 1px solid var(--line);
  border-radius: 8px;
  font-size: 0.92rem;
  transition: color 0.15s, border-color 0.15s, background-color 0.15s;
}

button.logout:hover {
  color: var(--seal);
  border-color: #d8b6ae;
  background: #faf3f0;
}

button.rebuild:hover:not(:disabled) {
  color: var(--indigo-deep);
  border-color: #b9c6d1;
  background: var(--indigo-wash);
}

button.rebuild:disabled {
  opacity: 0.55;
}

.llm-actions {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  margin-top: 0.9rem;
}

.llm-actions button.save {
  margin-top: 0;
}

button.llm-clear {
  padding: 0.6rem 1.2rem;
  background: var(--surface);
  color: var(--ink-2);
  border: 1px solid var(--line);
  border-radius: 8px;
  font-size: 0.92rem;
  transition: color 0.15s, border-color 0.15s, background-color 0.15s;
}

button.llm-clear:hover {
  color: var(--indigo-deep);
  border-color: #b9c6d1;
  background: var(--indigo-wash);
}

.llm-saved {
  font-size: 0.88rem;
  color: var(--indigo);
}

.llm-hint {
  margin-top: 0.8rem;
  font-size: 0.88rem;
  line-height: 1.65;
  color: var(--ink-3);
}
</style>