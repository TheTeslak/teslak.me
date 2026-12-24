import type { Root } from 'mdast'
import type { Plugin } from 'unified'
import { visit } from 'unist-util-visit'

/**
 * HTML parsers ignore the self-closing slash on anything that is not a void
 * element, so `<TextCopy value="…" />` or
 * `<span op75 i-simple-icons-signal />` in content would stay open and swallow
 * the rest of the paragraph (or document) once `rehype-raw` runs. Content is
 * left as written, so this pass rewrites every self-closing non-void
 * tag — components and ordinary elements alike — into an explicit open+close
 * pair before the HTML is parsed. Void elements (`<br/>`, `<img … />`) are
 * left alone: they never take a closing tag.
 */
const VOID_ELEMENTS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
])

// The attribute part must start with whitespace: without that anchor the tag
// name (`[\w.-]*`) and the attribute run can both match the same characters,
// which is ambiguous to backtrack through.
const selfClosingTagRE = /<([a-z][\w.-]*)(\s(?:"[^"]*"|'[^']*'|[^>"'])*?)?\/>/gi

const remarkComponentClose: Plugin<[], Root> = () => {
  return (tree) => {
    visit(tree, 'html', (node: { value: string }) => {
      if (!node.value.includes('/>')) return
      node.value = node.value.replace(selfClosingTagRE, (match, tag: string, attrs = '') =>
        VOID_ELEMENTS.has(tag.toLowerCase()) ? match : `<${tag}${attrs}></${tag}>`,
      )
    })
  }
}

export default remarkComponentClose
