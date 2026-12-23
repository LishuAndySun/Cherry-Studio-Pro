const translate = /\b(translate|translation|locali[sz]e|locali[sz]ation)\b|翻译|译文|本地化/i
const advanced =
  /\b(stack trace|deadlock|race condition|memory leak|security vulnerability|regression|architecture|root cause|performance profile|crash dump)\b|崩溃|死锁|竞态|内存泄漏|安全漏洞|根因|架构设计/i

const repositoryTypes = new Set(['bug', 'feature', 'documentation', 'infrastructure', 'enhancement', 'refactor'])

export function repositoryType(type) {
  if (repositoryTypes.has(type)) return type
  return type === 'question' ? 'enhancement' : 'feature'
}

export function classify(title, body = '') {
  const text = `${title}\n${body}`
  if (translate.test(text)) return 'translate'
  if (advanced.test(text)) return 'advanced'
  return 'primary'
}

export function labelPlan(title, body, labels, isPullRequest = false) {
  const names = new Set(labels.map((label) => (typeof label === 'string' ? label : label.name)))
  const category = isPullRequest ? 'review' : classify(title, body)
  const required =
    category === 'advanced'
      ? ['ai:pending', 'ai:advanced']
      : category === 'translate'
        ? ['ai:pending', 'ai:translate']
        : ['ai:pending']
  const text = `${title}\n${body}`
  const type = isPullRequest
    ? 'type:feature'
    : /\b(bug|crash|error|broken|regression)\b|崩溃|错误|故障/i.test(text)
      ? 'type:bug'
      : /\b(document|docs|readme|translation|translate)\b|文档|翻译/i.test(text)
        ? 'type:documentation'
        : /\b(feature|support|add)\b|功能|支持|新增/i.test(text)
          ? 'type:feature'
          : /\b(refactor|cleanup|simplify)\b|重构|清理/i.test(text)
            ? 'type:refactor'
            : /\b(question|how do i|why does)\b|如何|为什么/i.test(text)
              ? 'type:enhancement'
              : 'type:feature'
  const scope = /\b(upstream|official cherry studio)\b|上游/i.test(text) ? 'scope:upstream' : 'scope:pro'
  const additions = [...required, type, scope, 'status:triage']
  const existingType = [...names].some((name) => name.startsWith('type:'))
  const existingScope = [...names].some((name) => name.startsWith('scope:'))
  const existingStatus = [...names].some((name) => name.startsWith('status:'))
  return additions.filter(
    (name) =>
      !names.has(name) &&
      !(name.startsWith('type:') && existingType) &&
      !(name.startsWith('scope:') && existingScope) &&
      !(name.startsWith('status:') && existingStatus)
  )
}
