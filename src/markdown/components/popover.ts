/**
 * `<Popover trigger="GPG?" label="Why no GPG?">…</Popover>`: an inline
 * explainer. Everything here stays inline: the trigger lives inside a
 * paragraph, and a block element would make the HTML parser close the `<p>`
 * around it. The content is parked in a hidden `<span>` (not a `<template>`,
 * whose children parse5 stores out of reach of every later plugin) and moved
 * to a body-level surface when the popover opens (src/scripts/popover.ts).
 */
import type { ElementContent } from 'hast'
import type { MarkdownComponent, RenderMode } from '../component.ts'
import { attr, h, text } from '../hast.ts'

/**
 * `<p>` inside a popover arrives as `<span data-popover-paragraph>` (see
 * remark-popover-paragraphs.ts). On the site it becomes a block-styled span
 * that stays legal inside the surrounding paragraph; in a feed, plain text
 * runs separated by a space.
 */
function popoverParagraphs(children: ElementContent[], mode: RenderMode): ElementContent[] {
  const out: ElementContent[] = []
  for (const child of children) {
    const isParagraph =
      child.type === 'element' && child.properties?.dataPopoverParagraph !== undefined
    if (!isParagraph) {
      out.push(child)
      continue
    }
    if (mode === 'feed') {
      if (out.length) out.push(text(' '))
      out.push(...child.children)
    } else {
      out.push(h('span', { className: ['info-popover-p'] }, child.children))
    }
  }
  return out
}

export const popover: MarkdownComponent = {
  tag: 'popover',
  render(node, { mode, nextId }) {
    const trigger = attr(node, 'trigger') ?? ''
    const label = attr(node, 'label') ?? trigger
    const muted = attr(node, 'muted') != null
    // `inherit` (default), `prose` or `sm`: the surface's type scale.
    const size = attr(node, 'size')
    const children = popoverParagraphs(node.children, mode)

    // Feeds get the explanation inline in parentheses: without a viewport there
    // is nothing for a popover to be positioned against.
    if (mode === 'feed') return h('span', {}, [text(' ('), ...children, text(')')])

    const id = nextId('info-popover')
    return h(
      'info-popover',
      {
        className: [
          'info-popover-root',
          ...(muted ? ['is-muted'] : []),
          ...(size && size !== 'inherit' ? [`size-${size}`] : []),
        ],
        'data-label': label,
      },
      [
        h(
          'button',
          {
            type: 'button',
            className: ['info-popover-trigger'],
            // No `aria-label` on purpose: it would replace the visible trigger
            // text in the accessible name (WCAG 2.5.3). `label` names the
            // surface instead (InfoPopover.astro).
            'aria-expanded': 'false',
            'aria-controls': id,
          },
          [
            h('span', {}, [text(trigger)]),
            h('span', { className: ['popover-trigger-close-slot'], 'aria-hidden': 'true' }, [
              h('span', { className: ['i-ri-close-line', 'popover-trigger-close-icon'] }),
            ]),
          ],
        ),
        h('span', { className: ['info-popover-content'], hidden: true }, children),
      ],
    )
  },
}
