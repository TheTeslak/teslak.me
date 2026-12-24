/**
 * `<YouTubeEmbed id="…" [no-scale] />`: a poster button stands in for the
 * player so no third-party iframe loads until the reader asks for it;
 * src/scripts/markdown-interactions.ts swaps in the iframe on click. Without
 * `no-scale` the frame breaks out to 120 % of the column at `lg`.
 */
import type { MarkdownComponent } from '../component.ts'
import { translate } from '../../locales/messages.ts'
import { attr, h, text } from '../hast.ts'

export const youtubeEmbed: MarkdownComponent = {
  tag: 'youtubeembed',
  render(node, { mode, locale }) {
    const id = attr(node, 'id') ?? ''
    const title = attr(node, 'title') ?? `YouTube video player - ${id}`
    const poster = attr(node, 'poster') ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
    const start = attr(node, 'start')
    const noScale = attr(node, 'noScale') != null || attr(node, 'no-scale') != null
    // The CSP's `frame-src` (astro.config.ts) allows exactly this origin.
    const src = `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1${start ? `&start=${start}` : ''}`
    if (mode === 'feed')
      return h('p', {}, [
        h(
          'a',
          { href: `https://www.youtube.com/watch?v=${id}`, target: '_blank', rel: ['noopener'] },
          [text(title)],
        ),
      ])
    return h(
      'div',
      {
        className: [
          'youtube-embed',
          'aspect-16/9',
          'w-full',
          'rounded-[var(--radius-block)]',
          'shadow',
          'lg:max-w-none',
          ...(noScale ? [] : ['lg:w-[120%]', 'lg:-mx-[10%]']),
        ],
        'data-youtube-embed': '',
        'data-src': src,
        'data-title': title,
        role: 'region',
        'aria-label': title,
      },
      [
        h(
          'button',
          {
            type: 'button',
            className: ['youtube-poster'],
            'data-youtube-trigger': '',
            'aria-label': translate(locale, 'a11y-play-video', { title }),
          },
          [
            h('img', { src: poster, alt: '', loading: 'lazy', decoding: 'async' }),
            h('span', { className: ['youtube-play', 'i-basil-play-solid'], 'aria-hidden': 'true' }),
          ],
        ),
      ],
    )
  },
}
