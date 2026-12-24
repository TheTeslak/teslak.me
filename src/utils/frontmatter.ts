/**
 * Frontmatter for the Node scripts and tests, on the `yaml` package Astro
 * itself parses frontmatter with, so both read the same data.
 *
 * - A block opens with `---` at the very start of the file (after a BOM) and
 *   closes at the first line starting with `---`; no block, no data.
 * - `content` is everything after the closing `---`, minus one line break —
 *   the blank line before the body stays (`canonicalBody` trims it for the
 *   records).
 * - YAML 1.2 core schema plus the `timestamp` tag and `<<` merge keys, as in
 *   `@astrojs/internal-helpers`: an unquoted `2026-01-01` or
 *   `2026-01-01T10:00:00Z` is a `Date`, `yes` is a string, `012` is 12 and
 *   `1:30` a string (no YAML 1.1 rules).
 *
 * Node-safe: no `~/` alias, nothing from Vite.
 */
import { parseDocument } from 'yaml'

export interface Frontmatter {
  data: Record<string, unknown>
  content: string
}

const OPEN = '---'
const CLOSE = '\n---'

export function parseFrontmatter(source: string): Frontmatter {
  const text = source.replace(/^\uFEFF/, '')
  // `----` and longer are a thematic break, not a delimiter.
  if (!text.startsWith(OPEN) || text[OPEN.length] === '-') return { data: {}, content: text }

  const rest = text.slice(OPEN.length)
  const close = rest.indexOf(CLOSE)
  // The `\r` of a CRLF before the closing `---` belongs to the line break.
  const block = (close === -1 ? rest : rest.slice(0, close)).replace(/\r$/, '')
  let content = close === -1 ? '' : rest.slice(close + CLOSE.length)
  if (content.startsWith('\r')) content = content.slice(1)
  if (content.startsWith('\n')) content = content.slice(1)

  // Anything after the opening `---` on its line would name a front-matter
  // language; this repository has YAML only, so it is ignored.
  const yaml = block.slice(block.search(/\r?\n|$/))
  if (!yaml.replace(/^\s*#[^\n]+/gm, '').trim()) return { data: {}, content }

  const document = parseDocument(yaml, { customTags: ['timestamp'], merge: true, schema: 'core' })
  if (document.errors.length) throw document.errors[0]
  const data: unknown = document.toJS()
  return { data: (data ?? {}) as Record<string, unknown>, content }
}
