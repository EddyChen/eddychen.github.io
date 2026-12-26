#!/usr/bin/env node
// 一次性初始化 notes 仓库：若 catalog.json 不存在，原子创建 catalog.json + 一篇示例笔记。
// 用法：GITHUB_TOKEN=*** node scripts/seed-notes.mjs
// 可选 env：NOTES_OWNER（默认 EddyChen）、NOTES_REPO（默认 notes）、NOTES_BRANCH（默认 main）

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

async function getJson(url, init) {
  const res = await request(url, init)
  if (!res.ok) throw new Error(`GitHub API ${res.status} ${init?.method || 'GET'} ${url}: ${await res.text()}`)
  return res.json()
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

// 原子提交多个文件；兼容空仓库（首次提交：无 parent、POST 创建 ref）与已有仓库（PATCH ref）。
async function atomicCommit(files, message) {
  let commitSha = null
  let baseTreeSha = null
  const refRes = await request(`${repoBase}/git/ref/heads/${BRANCH}`)
  if (refRes.ok) {
    const ref = await refRes.json()
    commitSha = ref.object.sha
    const head = await getJson(`${repoBase}/git/commits/${commitSha}`)
    baseTreeSha = head.tree.sha
  }

  const tree = []
  for (const f of files) {
    const blob = await getJson(`${repoBase}/git/blobs`, {
      method: 'POST',
      body: JSON.stringify({ content: encodeBase64(f.content), encoding: 'base64' }),
    })
    tree.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.sha })
  }

  const treeBody = baseTreeSha ? { base_tree: baseTreeSha, tree } : { tree }
  const newTree = await getJson(`${repoBase}/git/trees`, {
    method: 'POST',
    body: JSON.stringify(treeBody),
  })

  const commitBody = { message, tree: newTree.sha }
  if (commitSha) commitBody.parents = [commitSha]
  const newCommit = await getJson(`${repoBase}/git/commits`, {
    method: 'POST',
    body: JSON.stringify(commitBody),
  })

  if (commitSha) {
    await request(`${repoBase}/git/refs/heads/${BRANCH}`, {
      method: 'PATCH',
      body: JSON.stringify({ sha: newCommit.sha }),
    })
  } else {
    // 空仓库：创建分支 ref（成为默认分支）
    await request(`${repoBase}/git/refs`, {
      method: 'POST',
      body: JSON.stringify({ ref: `refs/heads/${BRANCH}`, sha: newCommit.sha }),
    })
  }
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
  await atomicCommit(
    [
      { path: SAMPLE_PATH, content: SAMPLE_NOTE },
      { path: 'catalog.json', content: JSON.stringify(SAMPLE_CATALOG, null, 2) },
    ],
    'chore: seed notes repo with hello-world example',
  )
  console.log(`初始化完成：已创建 ${SAMPLE_PATH} + catalog.json（分支 ${BRANCH}）`)
}

seed().catch((e) => {
  console.error('种子脚本失败：', e.message || e)
  process.exit(1)
})