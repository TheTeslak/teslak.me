/** `<MediaCard variant="aside|float" image title …>`: an image with a caption block, the same in feeds. */
import type { MarkdownComponent } from '../component.ts'
import { attr, h, text } from '../hast.ts'

export const mediaCard: MarkdownComponent = {
  tag: 'mediacard',
  render(node) {
    const variant = attr(node, 'variant') ?? 'aside'
    const image = attr(node, 'image') ?? ''
    const title = attr(node, 'title') ?? ''
    const subtitle = attr(node, 'subtitle')
    const description = attr(node, 'description')
    const ratio = attr(node, 'ratio')

    const figure = h(
      'div',
      {
        className: ['media-card-figure', ...(ratio ? ['has-ratio'] : [])],
        ...(ratio ? { style: `aspect-ratio: ${ratio}` } : {}),
      },
      [h('img', { src: image, alt: title })],
    )

    const title_ = h('div', { className: ['media-card-title'] }, [text(title)])
    const subtitle_ = subtitle
      ? h('div', { className: ['media-card-subtitle'] }, [text(subtitle)])
      : undefined

    if (variant === 'float') {
      return h('div', { className: ['media-card', 'media-card--float'] }, [
        h('div', { className: ['media-card-float-block'] }, [
          figure,
          h('div', { className: ['media-card-meta'] }, [title_, ...(subtitle_ ? [subtitle_] : [])]),
        ]),
        ...node.children,
      ])
    }

    return h('div', { className: ['media-card', 'media-card--aside'] }, [
      figure,
      h('div', { className: ['media-card-info'] }, [
        title_,
        ...(subtitle_ ? [subtitle_] : []),
        ...(description ? [h('div', { className: ['media-card-desc'] }, [text(description)])] : []),
        ...node.children,
      ]),
    ])
  },
}
