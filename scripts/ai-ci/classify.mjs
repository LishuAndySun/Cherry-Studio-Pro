const translate = /\b(translate|translation|locali[sz]e|locali[sz]ation)\b|翻译|译文|本地化/i
const advanced =
  /\b(stack trace|deadlock|race condition|memory leak|security vulnerability|regression|architecture|root cause|performance profile|crash dump)\b|崩溃|死锁|竞态|内存泄漏|安全漏洞|根因|架构设计/i

export function classify(title, body = '') {
  const text = `${title}\n${body}`
  if (translate.test(text)) return 'ai:translate'
  if (advanced.test(text)) return 'ai:advanced'
  return null
}

export function labelPlan(title, body, labels) {
  const names = new Set(labels.map((label) => (typeof label === 'string' ? label : label.name)))
  if ([...names].some((name) => name.startsWith('ai:'))) return []
  const target = classify(title, body) ?? 'ai:pending'
  return names.has(target) ? [] : [target]
}
