import type { Paragraph, Root } from 'mdast'
import type { Plugin } from 'unified'
import { visit } from 'unist-util-visit'

/**
 * remark-github-blockquote-alert titles an alert with the upper-cased type
 * ("NOTE"); the site prints it capitalised ("Note"), the way GitHub does.
 * Runs right after `remarkAlertLooks` and rewrites only the
 * title paragraph it inserted.
 */
const remarkAlertTitles: Plugin<[], Root> = () => (tree) => {
  visit(tree, 'paragraph', (node: Paragraph) => {
    const data = node.data as { hProperties?: Record<string, unknown> } | undefined
    const className = data?.hProperties?.className
    if (className !== 'markdown-alert-title') return
    for (const child of node.children) {
      if (child.type === 'text' && /^[A-Z]+$/.test(child.value))
        child.value = child.value.charAt(0) + child.value.slice(1).toLowerCase()
    }
  })
}

export default remarkAlertTitles
