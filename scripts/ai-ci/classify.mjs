const translate = /\b(translate|translation|locali[sz]e|locali[sz]ation)\b|翻译|译文|本地化/i
const advanced =
  /\b(stack trace|deadlock|race condition|memory leak|security vulnerability|regression|architecture|root cause|performance profile|crash dump)\b|崩溃|死锁|竞态|内存泄漏|安全漏洞|根因|架构设计/i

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
  return required.filter((name) => !names.has(name))
}
