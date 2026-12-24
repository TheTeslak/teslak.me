import type { Blockquote, Root } from 'mdast'
import type { Plugin } from 'unified'
import { remarkAlert } from 'remark-github-blockquote-alert'
import { unified } from 'unified'
import { visit } from 'unist-util-visit'

const LOOKS = ['gloss', 'rubric', 'cartouche']
const MARKER_RE = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)[ \t]([^\]\n]*)\]/i

/**
 * GitHub alerts with an optional look after the type: `> [!NOTE gloss]` gets
 * the class `alert-gloss` (markdown.css). It calls `remarkAlert` itself,
 * because that plugin matches only the bare marker and replaces the
 * blockquote's `data`: the look has to come off before it and go on after.
 */
const remarkAlertLooks: Plugin<[], Root> = () => (tree, file) => {
  const looks = new Map<Blockquote, string>()
  visit(tree, 'blockquote', (node) => {
    const paragraph = node.children[0]
    const text = paragraph?.type === 'paragraph' ? paragraph.children[0] : undefined
    if (text?.type !== 'text') return
    const match = MARKER_RE.exec(text.value)
    if (!match) return
    const look = match[2].trim().toLowerCase()
    if (!LOOKS.includes(look))
      file.fail(`unknown alert look "${look}": use ${LOOKS.join(', ')}`, node)
    looks.set(node, look)
    text.value = `[!${match[1]}]${text.value.slice(match[0].length)}`
  })
  unified().use(remarkAlert).runSync(tree, file)
  for (const [node, look] of looks) {
    const { hProperties } = node.data as { hProperties: { className: string[] } }
    hProperties.className.push(`alert-${look}`)
  }
}

export default remarkAlertLooks
