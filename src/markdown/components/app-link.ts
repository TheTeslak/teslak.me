/**
 * `<AppLink to="…">`: external targets open in a new tab with
 * `rel="noopener noreferrer"` (rehype-external-links keeps an authored
 * `rel`); internal paths get the page's locale unless they already carry one.
 * Every other attribute passes through to the `<a>`. Feeds get absolute URLs,
 * since a reader resolves nothing against the site.
 */
import type { Properties } from 'hast'
import type { MarkdownComponent } from '../component.ts'
import { isSupportedLocale } from '../../locales/config.ts'
import { siteOrigin } from '../../utils/site.ts'
import { attr, h } from '../hast.ts'

export const appLink: MarkdownComponent = {
  tag: 'applink',
  render(node, { mode, locale }) {
    const to = attr(node, 'to') ?? ''
    const rest: Properties = { ...node.properties }
    delete rest.to
    delete rest[':to']
    if (to.startsWith('http')) {
      return h(
        'a',
        { ...rest, href: to, target: '_blank', rel: ['noopener', 'noreferrer'] },
        node.children,
      )
    }
    let href = to
    if (!to.startsWith('#') && !to.startsWith('mailto')) {
      const clean = to.replace(/^\//, '')
      const first = clean.split('/', 1)[0]
      href = isSupportedLocale(first) ? `/${clean}` : `/${locale}/${clean}`
    }
    if (mode === 'feed' && href.startsWith('/')) href = new URL(href, siteOrigin).toString()
    return h('a', { ...rest, href }, node.children)
  },
}
