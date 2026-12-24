import type { Html, Root } from 'mdast'
import type { Plugin } from 'unified'
import { visit } from 'unist-util-visit'

/**
 * Components that render a block (rehype-components.ts). Inline ones —
 * `Popover`, `AppLink`, `TextCopy` in running text — are not listed.
 */
const BLOCK_COMPONENTS = new Set([
  'articlelinks',
  'lightningglow',
  'mediacard',
  'nowentry',
  'photoshowcase',
  'postnoticebanner',
  'translationstats',
  'tweet',
  'youtubeembed',
])

/**
 * CommonMark only starts an HTML block when the whole opening tag is on its
 * first line, so the multi-line form content uses
 *
 *     <MediaCard
 *       image="…"
 *     />
 *
 * is a paragraph holding inline HTML, and the card would come out as
 * `<p><div class="media-card">…</div></p>` — invalid, and the browser closes
 * the `<p>` early. A paragraph that holds nothing but such a component is
 * turned back into the HTML block the author meant.
 */
const remarkBlockComponents: Plugin<[], Root> = () => (tree) => {
  visit(tree, 'paragraph', (node, index, parent) => {
    if (!parent || typeof index !== 'number') return
    const children = node.children.filter(
      (child) => !(child.type === 'text' && !child.value.trim()),
    )
    if (!children.length || !children.every((child) => child.type === 'html')) return
    const first = (children[0] as Html).value.match(/^<([a-z][\w-]*)/i)
    if (!first || !BLOCK_COMPONENTS.has(first[1].toLowerCase())) return
    const html: Html = {
      type: 'html',
      value: node.children.map((child) => (child as { value: string }).value).join(''),
      position: node.position,
    }
    parent.children.splice(index, 1, html)
    return index + 1
  })
}

export default remarkBlockComponents
