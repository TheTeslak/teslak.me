/** `<ArticleLinks links="slug-a, slug-b" />`: cards linking to other articles in this locale. */
import type { ElementContent } from 'hast'
import type { MarkdownComponent } from '../component.ts'
import { extractExcerpt } from '../../utils/content-cleanup.ts'
import { h, listAttr, text } from '../hast.ts'

export const articleLinks: MarkdownComponent = {
  tag: 'articlelinks',
  needsContent: true,
  render(node, { content, locale }) {
    const links = listAttr(node, 'links')
    if (!links.length) return undefined

    const cards: ElementContent[] = []
    for (const slug of links) {
      // The translation in this locale, whatever its visibility, as written.
      const article = content?.get('articles', locale, slug)
      if (!article) continue
      const { data, body } = article
      const title = data.title || data.display || slug
      cards.push(
        h('a', { href: `/${locale}/${slug}`, className: ['article-link-card'] }, [
          h('span', { className: ['article-link-title'] }, [text(title)]),
          h('span', { className: ['article-link-excerpt'] }, [text(extractExcerpt(body, 400))]),
        ]),
      )
    }
    if (!cards.length) return undefined
    return h('div', { className: ['article-links'] }, cards)
  },
}
