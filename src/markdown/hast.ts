/**
 * Small hast builders and attribute readers for the Markdown component
 * renderers (src/markdown/components). Plain Node: no `~/`, no `astro:*`.
 */
import type { Element, ElementContent, Properties } from 'hast'

export function h(
  tagName: string,
  properties: Properties = {},
  children: ElementContent[] = [],
): Element {
  return { type: 'element', tagName, properties, children }
}

export function text(value: string): ElementContent {
  return { type: 'text', value }
}

/**
 * An attribute as authored, also under its `:name` binding form: content
 * writes `:limit="4"` and `limit="4"` interchangeably, and both arrive as
 * strings.
 */
export function attr(node: Element, name: string): string | undefined {
  const props = node.properties ?? {}
  for (const key of [name, `:${name}`]) {
    const value = (props as Record<string, unknown>)[key]
    if (value == null) continue
    if (Array.isArray(value)) return value.join(' ')
    return String(value)
  }
  return undefined
}

/** A list attribute: `"a, b"` or an array literal with either quote style (`['a', 'b']`). */
export function listAttr(node: Element, name: string): string[] {
  const raw = attr(node, name)
  if (!raw) return []
  const trimmed = raw.trim()
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed.replace(/'/g, '"'))
      if (Array.isArray(parsed)) return parsed.map(String)
    } catch {}
  }
  return trimmed
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}
