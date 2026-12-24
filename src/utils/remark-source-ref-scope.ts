import type { Html, Root } from 'mdast'
import type { Plugin } from 'unified'
import { visit } from 'unist-util-visit'

/** Set on raw `<a>` tags that get no `src-ref-N` id; read by rehype-sources.ts. */
export const SOURCE_REF_SKIP_ATTRIBUTE = 'data-src-ref-skip'

const BLOCK_PARENTS = new Set(['root', 'blockquote', 'listItem'])

/**
 * Decides which anchors get a `src-ref-N` id: Markdown links and inline
 * `<a href="http…">` tags do, links inside a raw HTML *block* (a `<Tweet>`, a
 * `<p flex>` contact row) do not. After rehype-raw every anchor looks alike,
 * so the distinction is made here, while the Markdown tree still tells blocks
 * from inline HTML: anchors to skip get a marker attribute, which
 * rehype-sources honours and then removes.
 */
const remarkSourceRefScope: Plugin<[], Root> = () => (tree) => {
  visit(tree, 'html', (node: Html, _index, parent) => {
    if (!parent) return
    if (BLOCK_PARENTS.has(parent.type)) {
      node.value = node.value.replace(/<a(?=[\s>/])/gi, `<a ${SOURCE_REF_SKIP_ATTRIBUTE}`)
      return
    }
    // Inline `<a>` counts only as `<a ` with a double-quoted http(s) `href`.
    if (/^<a\b/i.test(node.value) && !/^<a [^>]*href="https?:\/\/[^"]+"/.test(node.value))
      node.value = node.value.replace(/^<a/i, `<a ${SOURCE_REF_SKIP_ATTRIBUTE}`)
  })
}

export default remarkSourceRefScope
