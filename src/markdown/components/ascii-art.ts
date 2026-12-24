/**
 * `<ascii-art>`, emitted by remark-ascii.ts for both outputs (the remark
 * plugins are one list shared by site and feed, so the feed branch has to
 * live here). The site keeps the element; a feed reader gets the `<pre>`
 * alone: there is no custom element to upgrade there and nothing to click.
 */
import type { Element } from 'hast'
import type { MarkdownComponent } from '../component.ts'

export const asciiArt: MarkdownComponent = {
  tag: 'ascii-art',
  render(node, { mode }) {
    if (mode !== 'feed') return node
    const pre = node.children.find(
      (child): child is Element => child.type === 'element' && child.tagName === 'pre',
    )
    return pre ? [pre] : undefined
  },
}
