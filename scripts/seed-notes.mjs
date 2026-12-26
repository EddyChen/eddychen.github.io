#!/usr/bin/env node
// 一次性初始化 notes 仓库：若 catalog.json 不存在，创建 catalog.json + 一篇示例笔记。
// 用法：GITHUB_TOKEN=*** node scripts/seed-notes.mjs
// 可选 env：NOTES_OWNER（默认 EddyChen）、NOTES_REPO（默认 notes）、NOTES_BRANCH（默认 main）
//
// 为什么用 Contents API 而不是 Git Data API（blobs/trees/commits）：
//   Git Data API 在完全空仓库上返回 409 "Git Repository is empty"，无法创建首个提交；
//   Contents API 的首个 PUT 能初始化空仓库（建分支 + 首提交）。代价是一文件一提交（非原子），
//   种子场景可接受；站点运行时写入（writeNote）仍走 Git Data API 保原子（那时仓库已非空）。

const TOKEN = process.env.GITHUB_TOKEN
const OWNER = process.env.NOTES_OWNER || 'EddyChen'
const REPO = process.env.NOTES_REPO || 'notes'
const BRANCH = process.env.NOTES_BRANCH || 'main'
const API = 'https://api.github.com'

if (!TOKEN) {
  console.error('缺少 GITHUB_TOKEN 环境变量（需要一个对 notes 仓库授 Contents:Read/Write 的 PAT）')
  process.exit(1)
}

const headers = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: 'application/vnd.github+json',
  'Content-Type': 'application/json',
}
const repoBase = `${API}/repos/${OWNER}/${REPO}`

async function request(url, init = {}) {
  return fetch(url, { ...init, headers })
}

// Node 脚本（非浏览器），可用 Buffer 做 utf-8 → base64
function encodeBase64(str) {
  return Buffer.from(str, 'utf-8').toString('base64')
}

const today = new Date().toISOString().slice(0, 10)
const SAMPLE_PATH = 'dev/hello-world.md'
const SAMPLE_NOTE = `---
title: Hello World
date: ${today}
tags: [dev]
summary: 示例笔记，可随意编辑或删除。
---

# 欢迎

这是你知识库的第一篇示例笔记。用「随手记」页写新笔记，或直接编辑本仓库的 Markdown。
`
const SAMPLE_CATALOG = [
  {
    title: 'Hello World',
    date: today,
    tags: ['dev'],
    summary: '示例笔记，可随意编辑或删除。',
    category: 'dev',
    path: SAMPLE_PATH,
  },
]

// 创建/更新单个文件。已存在则先取其 sha（更新需 sha，防误覆盖）；新建（GET 404）无需 sha。
async function putFile(path, content, message) {
  let sha
  const ex = await request(`${repoBase}/contents/${path}?ref=${encodeURIComponent(BRANCH)}`)
  if (ex.ok) {
    const j = await ex.json()
    sha = Array.isArray(j) ? j[0]?.sha : j.sha
  }
  const body = { message, content: encodeBase64(content), branch: BRANCH }
  if (sha) body.sha = sha
  const res = await request(`${repoBase}/contents/${path}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`GitHub API ${res.status} PUT contents/${path}: ${await res.text()}`)
  return res.json()
}

async function seed() {
  const catRes = await request(`${repoBase}/contents/catalog.json`)
  if (catRes.ok) {
    console.log('catalog.json 已存在，仓库已初始化，跳过。')
    return
  }
  if (catRes.status !== 404) {
    throw new Error(`读取 catalog.json 失败：${catRes.status} ${await catRes.text()}`)
  }

  console.log('catalog.json 不存在，开始初始化（示例笔记 + catalog）…')
  await putFile(SAMPLE_PATH, SAMPLE_NOTE, 'chore: seed notes repo with hello-world example')
  await putFile('catalog.json', JSON.stringify(SAMPLE_CATALOG, null, 2), 'chore: add catalog.json')
  console.log(`初始化完成：已创建 ${SAMPLE_PATH} + catalog.json（分支 ${BRANCH}）`)
}

seed().catch((e) => {
  console.error('种子脚本失败：', e.message || e)
  process.exit(1)
})