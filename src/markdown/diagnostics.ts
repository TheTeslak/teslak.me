/**
 * What an author gets told about a Markdown file, with its line and column:
 * a tag that is neither HTML, SVG, a custom element nor a registered
 * component fails the build (rehype-raw would pass it through as an empty
 * element); an image without a text alternative is a warning, which
 * `pnpm lint:md` prints. Plain Node: relative imports only.
 */
import type { Element, Root as HastRoot } from 'hast'
import type { Image, Root as MdastRoot } from 'mdast'
import type { Plugin } from 'unified'
import { htmlTagNames } from 'html-tag-names'
import { svgTagNames } from 'svg-tag-names'
import { visit } from 'unist-util-visit'
import { components } from './components/registry.ts'

const KNOWN = new Set([...htmlTagNames, ...svgTagNames, ...components.map(({ tag }) => tag)])

/** Edit distance, for "did you mean". */
function distance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const current = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1))
      previous = current
    }
  }
  return row[b.length]
}

function suggestion(tag: string) {
  const [best] = components
    .map(({ tag: known }) => ({ known, d: distance(tag, known) }))
    .sort((x, y) => x.d - y.d)
  return best && best.d <= 3 ? `; did you mean <${best.known}> (case does not matter)?` : ''
}

/** The tag as the author typed it (`<PhotoShowCase`), not as rehype-raw lowercased it. */
function authored(source: string, node: Element) {
  const offset = node.position?.start.offset
  if (offset === undefined) return node.tagName
  return /^<([\w-]+)/.exec(source.slice(offset))?.[1] ?? node.tagName
}

/** Runs right after rehype-raw, before any plugin turns tags into markup. */
export const rehypeDiagnostics: Plugin<[], HastRoot> = () => (tree, file) => {
  const unknown: string[] = []
  let first: Element | undefined
  visit(tree, 'element', (node: Element) => {
    const tag = node.tagName
    if (!tag.includes('-') && !KNOWN.has(tag) && !KNOWN.has(tag.toLowerCase())) {
      const line = node.position ? `${node.position.start.line}:${node.position.start.column}` : '?'
      unknown.push(`<${authored(String(file.value), node)}> at ${line}${suggestion(tag)}`)
      first ??= node
    }
    if (tag === 'img' && node.properties.alt === undefined)
      file.message('image without alt: describe it, or write alt="" if it is decorative', node)
  })
  if (unknown.length) file.fail(`unknown component or HTML tag: ${unknown.join(', ')}`, first)
}

/** A Markdown image `![](…)` with no text: Markdown cannot say "decorative". */
export const remarkImageAlt: Plugin<[], MdastRoot> = () => (tree, file) => {
  visit(tree, 'image', (node: Image) => {
    if (!node.alt?.trim())
      file.message('image without alt: describe it, or use <img alt=""> if it is decorative', node)
  })
}
