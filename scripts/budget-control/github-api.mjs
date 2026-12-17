import { fetchAllPages } from './core.mjs'

export function createGitHubClient({ repo, token, fetchImpl = fetch }) {
  if (!token) throw new Error('Missing GitHub token')
  const headers = {
    accept: 'application/vnd.github+json',
    authorization: `Bearer ${token}`,
    'x-github-api-version': '2022-11-28'
  }

  const request = async (path, options = {}) => {
    const response = await fetchImpl(`https://api.github.com/repos/${repo}/${path}`, {
      ...options,
      headers: { ...headers, ...options.headers }
    })
    if (!response.ok)
      throw new Error(`GitHub API ${options.method ?? 'GET'} ${path} failed with HTTP ${response.status}`)
    if (response.status === 204) return null
    return response.json()
  }

  return {
    request,
    artifacts: () => fetchAllPages(request, 'actions/artifacts', 'artifacts'),
    runs: () => fetchAllPages(request, 'actions/runs', 'workflow_runs'),
    caches: () => fetchAllPages(request, 'actions/caches', 'actions_caches'),
    cacheUsage: () => request('actions/cache/usage'),
    deleteArtifact: (id) => request(`actions/artifacts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    deleteCache: (id) => request(`actions/caches/${encodeURIComponent(id)}`, { method: 'DELETE' })
  }
}
