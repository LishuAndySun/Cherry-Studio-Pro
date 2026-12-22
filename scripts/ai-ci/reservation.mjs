// A Git ref is a durable, create-if-absent reservation shared by all runs.
// Reservations are intentionally never released: a timeout may still be billed.
export async function reserveSlot({ owner, repo, token, commit, slot, fetchImplementation = fetch }) {
  if (!/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) throw new Error('Invalid repository')
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('Invalid commit')
  if (!/^\d{4}-\d{2}-\d{2}-(0800|2200)$/.test(slot)) throw new Error('Invalid slot')
  if (!token) throw new Error('Missing reservation token')
  const response = await fetchImplementation(`https://api.github.com/repos/${owner}/${repo}/git/refs`, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(30_000),
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'content-type': 'application/json',
      'x-github-api-version': '2022-11-28'
    },
    body: JSON.stringify({ ref: `refs/tags/ai-ci-reservations/${slot}`, sha: commit })
  })
  if (response.status === 201) return true
  // 422 can also mean an invalid ref or policy failure; both must fail closed.
  if (response.status === 422) return false
  throw new Error(`Reservation failed: HTTP ${response.status}`)
}
