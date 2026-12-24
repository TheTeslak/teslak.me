import type { Html, Parent, Root } from 'mdast'
import type { Plugin } from 'unified'
import { visit } from 'unist-util-visit'

/**
 * Content splits a popover's explanation into paragraphs:
 *
 *   Mail me <Popover trigger="GPG?" label="…"><p>GPG is…</p><p>Email is…</p></Popover>
 *
 * The whole line is a Markdown paragraph and `rehype-raw` is a real HTML parser: the
 * first `<p>` would close the surrounding `<p>`, and the popover with it
 * (CLAUDE.md, "keep inline things inline"). So inside a `<Popover>` — and only
 * there — `<p>`/`</p>` become a marked `<span>` before the HTML is parsed;
 * `renderPopover` turns the marker into `.info-popover-p` (site) or plain
 * spaced text (feed). The content itself is left as written.
 */
const popoverOpenRE = /<Popover\b(?:"[^"]*"|'[^']*'|[^>"'])*>/g
const popoverCloseRE = /<\/Popover\s*>/g
const paragraphOpenRE = /<p(?:\s(?:"[^"]*"|'[^']*'|[^>"'])*)?>/gi
const paragraphCloseRE = /<\/p\s*>/gi

export const POPOVER_PARAGRAPH_ATTRIBUTE = 'data-popover-paragraph'

function rewriteParagraphs(html: string) {
  return html
    .replace(paragraphOpenRE, `<span ${POPOVER_PARAGRAPH_ATTRIBUTE}>`)
    .replace(paragraphCloseRE, '</span>')
}

/** Rewrites `<p>` inside `<Popover>…</Popover>` runs within one HTML string. */
function rewriteWithin(html: string, depth: number): { value: string; depth: number } {
  let out = ''
  let rest = html
  while (rest) {
    popoverOpenRE.lastIndex = 0
    popoverCloseRE.lastIndex = 0
    const open = popoverOpenRE.exec(rest)
    const close = popoverCloseRE.exec(rest)
    const next = [open, close]
      .filter((m): m is RegExpExecArray => m !== null)
      .sort((a, b) => a.index - b.index)[0]
    const head = next ? rest.slice(0, next.index) : rest
    out += depth > 0 ? rewriteParagraphs(head) : head
    if (!next) break
    out += next[0]
    depth = next === open ? depth + 1 : Math.max(0, depth - 1)
    rest = rest.slice(next.index + next[0].length)
  }
  return { value: out, depth }
}

const remarkPopoverParagraphs: Plugin<[], Root> = () => {
  return (tree) => {
    visit(tree, (node) => {
      if (!('children' in node)) return
      const parent = node as Parent
      if (!parent.children.some((child) => child.type === 'html' && /<Popover\b/.test(child.value)))
        return
      let depth = 0
      for (const child of parent.children) {
        if (child.type !== 'html') continue
        const result = rewriteWithin((child as Html).value, depth)
        ;(child as Html).value = result.value
        depth = result.depth
      }
    })
  }
}

export default remarkPopoverParagraphs
