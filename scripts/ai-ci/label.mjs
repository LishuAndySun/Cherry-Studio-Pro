import { pathToFileURL } from 'node:url'

import { labelPlan } from './classify.mjs'

export async function applyLabels({ env, request }) {
  const number = Number(env.GH_NUMBER)
  if (!Number.isSafeInteger(number) || number < 1) throw new Error('Invalid issue number')
  const labels = JSON.parse(env.GH_LABELS ?? '[]')
  const additions = labelPlan(env.GH_TITLE ?? '', env.GH_BODY ?? '', labels)
  if (!additions.length) return 'unchanged'
  const response = await request(`https://api.github.com/repos/${env.GH_REPOSITORY}/issues/${number}/labels`, {
    method: 'POST',
    redirect: 'error',
    headers: {
      authorization: `Bearer ${env.GH_TOKEN}`,
      accept: 'application/vnd.github+json',
      'content-type': 'application/json'
    },
    body: JSON.stringify({ labels: additions })
  })
  if (!response.ok) throw new Error(`GitHub label error: HTTP ${response.status}`)
  return 'labeled'
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await applyLabels({ env: process.env, request: fetch })
