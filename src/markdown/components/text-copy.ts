/**
 * `<TextCopy text="…" />` / `<TextCopy :slice="[0, -1]">slot</TextCopy>`:
 * the slot, then a small copy button. The button copies `text` if given,
 * otherwise the wrapper's trimmed text, sliced by `slice`
 * (src/scripts/markdown-interactions.ts). A `<span>` when it sits in running
 * text, which a block element would split.
 */
import type { Element, Root } from 'hast'
import type { MarkdownComponent } from '../component.ts'
import { translate } from '../../locales/messages.ts'
import { attr, h, listAttr, text } from '../hast.ts'

const PHRASING_PARENTS = new Set([
  'p',
  'span',
  'a',
  'em',
  'strong',
  'li',
  'td',
  'th',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
])

function isPhrasingParent(parent: Element | Root): boolean {
  return parent.type === 'element' && PHRASING_PARENTS.has(parent.tagName)
}

export const textCopy: MarkdownComponent = {
  tag: 'textcopy',
  render(node, { mode, locale, parent }) {
    const inline = isPhrasingParent(parent)
    const value = attr(node, 'text') ?? attr(node, 'value')
    const slice = listAttr(node, 'slice')
      .map(Number)
      .filter((n) => Number.isInteger(n))
    const tag = inline ? 'span' : 'div'
    if (mode === 'feed') {
      if (node.children.length) return h(tag, {}, node.children)
      const code = h('code', {}, [text(value ?? '')])
      return inline ? code : h('p', {}, [code])
    }
    const label = translate(locale, 'a11y-copy')
    return h(
      tag,
      {
        className: ['text-copy', 'gap-1', 'items-center'],
        'data-text-copy': '',
        ...(value != null ? { 'data-value': value } : {}),
        ...(slice.length ? { 'data-slice': slice.join(',') } : {}),
      },
      [
        ...node.children,
        h(
          'button',
          {
            type: 'button',
            title: label,
            'aria-label': label,
            className: [
              'text-copy-button',
              'inline',
              'ml2',
              'op30',
              'hover:op100',
              'text-sm',
              'transition',
            ],
          },
          [
            h('span', { className: ['text-copy-icon', 'i-carbon-copy'], 'aria-hidden': 'true' }),
            h('span', {
              className: ['text-copy-feedback', 'i-carbon-checkmark', 'text-green'],
              'aria-hidden': 'true',
            }),
          ],
        ),
      ],
    )
  },
}
