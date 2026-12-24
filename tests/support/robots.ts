/**
 * Reads a robots.txt the way RFC 9309 crawlers do, so tests can ask "may this
 * bot fetch this path?" instead of matching rule text: a bot uses the group
 * naming it (else `*`); the longest matching rule wins, `Allow` on a tie;
 * `*` matches any run of characters and a trailing `$` anchors the end.
 */

interface Rule {
  allow: boolean
  pattern: string
}

export interface Robots {
  allows: (userAgent: string, path: string) => boolean
  agents: string[]
}

function matches(pattern: string, path: string) {
  const anchored = pattern.endsWith('$')
  const source = (anchored ? pattern.slice(0, -1) : pattern)
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*')
  return new RegExp(`^${source}${anchored ? '$' : ''}`).test(path)
}

export function parseRobots(text: string): Robots {
  const groups = new Map<string, Rule[]>()
  let current: string[] = []
  let readingAgents = false
  for (const raw of text.split('\n')) {
    const line = raw.replace(/#.*$/, '').trim()
    const match = /^([a-z-]+):(.*)$/i.exec(line)
    if (!match) continue
    const key = match[1]
    const value = match[2].trim()
    const field = key.toLowerCase()
    if (field === 'user-agent') {
      if (!readingAgents) current = []
      readingAgents = true
      const agent = value.toLowerCase()
      current.push(agent)
      if (!groups.has(agent)) groups.set(agent, [])
    } else if (field === 'allow' || field === 'disallow') {
      readingAgents = false
      if (!value) continue
      for (const agent of current)
        groups.get(agent)!.push({ allow: field === 'allow', pattern: value })
    }
  }

  return {
    agents: [...groups.keys()],
    allows(userAgent, path) {
      const rules = groups.get(userAgent.toLowerCase()) ?? groups.get('*') ?? []
      let best: Rule | undefined
      for (const rule of rules) {
        if (!matches(rule.pattern, path)) continue
        if (
          !best ||
          rule.pattern.length > best.pattern.length ||
          (rule.pattern.length === best.pattern.length && rule.allow)
        )
          best = rule
      }
      return best?.allow ?? true
    },
  }
}
