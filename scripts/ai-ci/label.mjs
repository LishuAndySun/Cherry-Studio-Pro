import { pathToFileURL } from 'node:url'

import { labelPlan } from './classify.mjs'

export async function applyLabels({ env, request }) {
  const number = Number(env.GH_NUMBER)
  if (!Number.isSafeInteger(number) || number < 1) throw new Error('Invalid issue number')
  const root = `https://api.github.com/repos/${env.GH_REPOSITORY}`
  const headers = {
    authorization: `Bearer ${env.GH_TOKEN}`,
    accept: 'application/vnd.github+json',
    'content-type': 'application/json'
  }
  async function call(path, method = 'GET', body) {
    return request(`${root}/${path}`, {
      method,
      redirect: 'error',
      headers,
      ...(body ? { body: JSON.stringify(body) } : {})
    })
  }
  const repositoryLabels = await call('labels?per_page=100')
  if (!repositoryLabels.ok) throw new Error(`GitHub label error: HTTP ${repositoryLabels.status}`)
  await repositoryLabels.json()
  const issueLabels = await call(`issues/${number}/labels`)
  if (!issueLabels.ok) throw new Error(`GitHub label error: HTTP ${issueLabels.status}`)
  const labels = await issueLabels.json()
  const additions = labelPlan(env.GH_TITLE ?? '', env.GH_BODY ?? '', labels, env.GH_IS_PULL_REQUEST === 'true')
  if (!additions.length) return 'unchanged'
  const response = await call(`issues/${number}/labels`, 'POST', { labels: additions })
  if (!response.ok) throw new Error(`GitHub label error: HTTP ${response.status}`)
  return 'labeled'
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await applyLabels({ env: process.env, request: fetch })
