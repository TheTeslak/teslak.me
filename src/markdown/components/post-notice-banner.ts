/**
 * `<PostNoticeBanner original-locale="ru" [post-type="note"] [is-draft] />`:
 * the "not translated yet" banner, translated at build time; with `is-draft`
 * the draft notice instead, so the template article can show both.
 */
import type { MarkdownComponent } from '../component.ts'
import { translate } from '../../locales/messages.ts'
import { attr, h, text } from '../hast.ts'

export const postNoticeBanner: MarkdownComponent = {
  tag: 'postnoticebanner',
  render(node, { locale }) {
    const rawIsDraft = attr(node, 'isDraft') ?? attr(node, 'is-draft')
    if (rawIsDraft != null && rawIsDraft !== 'false') {
      return h(
        'div',
        {
          className: [
            'prose',
            'm-auto',
            'my-8',
            'slide-enter',
            'text-center',
            'font-wisper',
            'text-3xl',
            'text-gray-400',
            // `!`: the element is also `.prose`, whose colour (markdown.css)
            // sits in a later cascade layer than the utilities.
            'dark:!text-gray-500',
            'select-none',
          ],
        },
        [text(translate(locale, 'post-draft'))],
      )
    }
    const originalLocale = (
      attr(node, 'originalLocale') ??
      attr(node, 'original-locale') ??
      'en'
    ).toUpperCase()
    const postType = attr(node, 'postType') ?? attr(node, 'post-type') ?? 'blog'
    return h(
      'div',
      {
        className: [
          'prose',
          'm-auto',
          'my-8',
          'slide-enter',
          'bg-blue-4/10',
          // `!`: `.prose { color }` sits in a later cascade layer than the
          // utilities (src/styles/layers.css).
          '!text-blue-4',
          'border-l-3',
          'border-blue-4',
          'px4',
          'py3',
          'flex',
          'gap-2',
          'items-center',
        ],
      },
      [
        h('div', {
          className: ['i-carbon-translate', 'text-lg', 'flex-none'],
          'aria-hidden': 'true',
        }),
        h('span', { className: ['text-[75%]', 'leading-tight'] }, [
          text(translate(locale, 'post-not-translated', { lang: originalLocale, type: postType })),
        ]),
      ],
    )
  },
}
