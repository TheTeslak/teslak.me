import type { Paragraph, Root, RootContent, Text } from 'mdast'
import type { Plugin } from 'unified'
import type { SupportedLocale } from '../locales/config.ts'
import { getAsciiPreset } from '../data/ascii.ts'
import { defaultLocale, isSupportedLocale } from '../locales/config.ts'
import { translate } from '../locales/messages.ts'

/**
 * `::: ascii <preset>` … `:::` — a clickable piece of ASCII art.
 *
 * The art is either written between the markers (inline art; the label after
 * `ascii` is then only a name) or, when the block is empty, the named preset
 * from `src/data/ascii.ts`. Inline art is taken from the raw source lines — by
 * the time remark sees it, Markdown would have turned it into paragraphs,
 * lists or code. The `<pre>` is rendered
 * here, at build time, which means the art is on
 * the page (and in the feed) whether or not the script ever runs. Behaviour —
 * copy, flash, sparks — lives in `src/scripts/ascii-art.ts`.
 *
 * Imports are relative `.ts` on purpose: this module also runs under plain
 * Node in the feed pipeline and tests/unit, where `~/` does not exist.
 */
const openRE = /^:{3,}\s*ascii\b(.*)$/
const closeRE = /^:{3,}\s*$/

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => {
    switch (c) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      case "'":
        return '&#39;'
      default:
        return c
    }
  })
}

function localeFromFile(path: string): SupportedLocale {
  const match = path.match(/(?:articles|pages)[/\\]([^/\\]+)[/\\]/)
  return match && isSupportedLocale(match[1]) ? match[1] : defaultLocale
}

function firstLineOf(
  paragraph: Paragraph,
): { text: Text; line: string; newline: number } | undefined {
  const first = paragraph.children[0]
  if (first?.type !== 'text') return undefined
  const newline = first.value.indexOf('\n')
  return {
    text: first,
    line: newline === -1 ? first.value : first.value.slice(0, newline),
    newline,
  }
}

function isCloseMarker(node: RootContent): boolean {
  if (node.type !== 'paragraph') return false
  const first = node.children[0]
  return node.children.length === 1 && first?.type === 'text' && closeRE.test(first.value.trim())
}

/**
 * The lines between the opening and closing markers, cleaned: a
 * blockquote prefix and trailing whitespace (including U+2800, the Braille
 * blank) removed, blank lines at either end dropped.
 */
function inlineArt(source: string, from: number, to: number): string {
  const lines = source
    .slice(from, to)
    .split('\n')
    .map((line) => line.replace(/^[ \t]*>[ \t]?/, '').replace(/[\s\u2800]+$/, ''))
  while (lines.length && lines[0] === '') lines.shift()
  while (lines.length && lines[lines.length - 1] === '') lines.pop()
  return lines.join('\n')
}

function asciiHtml(name: string, art: string, copiedLabel: string): RootContent {
  const label = name ? `${name} (ASCII)` : 'ASCII art'
  return {
    type: 'html',
    value: [
      '<ascii-art class="ascii-wrapper relative inline-block my-6"',
      ` role="button" tabindex="0" aria-label="${escapeHtml(label)}"`,
      ` data-ascii-copied="${escapeHtml(copiedLabel)}">`,
      `<pre class="ascii-art font-mono">${escapeHtml(art)}</pre>`,
      '<span class="sr-only" role="status" aria-live="polite" data-ascii-status></span>',
      '</ascii-art>',
    ].join(''),
  }
}

const remarkAscii: Plugin<[], Root> = () => {
  return (tree, file) => {
    const locale = localeFromFile(String(file?.path ?? file?.history?.[0] ?? ''))
    const copiedLabel = `${translate(locale, 'state-link-copied')}!`
    const source = String(file?.value ?? '')
    const children = tree.children

    for (let i = 0; i < children.length; i++) {
      const node = children[i]
      if (node.type !== 'paragraph') continue
      const head = firstLineOf(node)
      if (!head) continue
      const match = head.line.trim().match(openRE)
      if (!match) continue

      const name = match[1].trim()

      // The opening marker must be followed by a blank line: the marker
      // paragraph ends right there.
      if (head.newline !== -1) file.fail('missing blank line after opening ascii block.', node)

      let closeIndex = -1
      for (let j = i + 1; j < children.length; j++) {
        if (isCloseMarker(children[j])) {
          closeIndex = j
          break
        }
      }
      if (closeIndex === -1) file.fail('unclosed ascii block.', node)

      const from = node.position?.end.offset
      const to = children[closeIndex].position?.start.offset
      let art = from != null && to != null ? inlineArt(source, from, to) : ''
      if (!art) {
        if (!name) file.fail('empty ascii block.', node)
        art = getAsciiPreset(name) ?? ''
        if (!art) file.fail(`unknown ascii preset "${name}".`, node)
      }

      children.splice(i, closeIndex - i + 1, asciiHtml(name, art, copiedLabel))
    }
  }
}

export default remarkAscii
