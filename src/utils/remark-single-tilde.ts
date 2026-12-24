import type { Delete, Parent, Root, Text } from 'mdast'
import type { Plugin } from 'unified'
import { visit } from 'unist-util-visit'

/**
 * GFM in remark strikes `~text~` through as well as `~~text~~`, but content
 * that writes `~некоторые~` (ru/robophobia) means the tildes literally and is
 * not edited, so a `delete` node whose source opens with a single tilde goes
 * back to text, tildes included. Only the double form strikes through.
 */
const remarkSingleTilde: Plugin<[], Root> = () => {
  return (tree, file) => {
    const source = String(file.value ?? '')
    if (!source.includes('~')) return
    visit(tree, 'delete', (node: Delete, index, parent: Parent | undefined) => {
      if (!parent || typeof index !== 'number') return
      const start = node.position?.start.offset
      const end = node.position?.end.offset
      if (start == null || end == null) return
      if (source.startsWith('~~', start)) return
      const open: Text = { type: 'text', value: '~' }
      const close: Text = { type: 'text', value: '~' }
      parent.children.splice(index, 1, open, ...node.children, close)
      return index + node.children.length + 2
    })
  }
}

export default remarkSingleTilde
