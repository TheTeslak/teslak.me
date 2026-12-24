/** `<NowEntry date="YYYY-MM-DD">…</NowEntry>`: one dated entry of the /now page. */
import type { SupportedLocale } from '../../locales/config.ts'
import type { MarkdownComponent } from '../component.ts'
import { localeConfig } from '../../locales/config.ts'
import { attr, h, text } from '../hast.ts'

function formatNowDate(value: string, locale: SupportedLocale) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return value
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  const formatted = new Intl.DateTimeFormat(localeConfig[locale].languageTag, {
    day: 'numeric',
    month: 'long',
    ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}),
  }).format(date)
  return locale === 'ru' ? formatted.replace(/\s*г\.$/, '') : formatted
}

export const nowEntry: MarkdownComponent = {
  tag: 'nowentry',
  render(node, { locale }) {
    const date = attr(node, 'date') || ''
    return h('section', { className: ['now-entry'] }, [
      // The year shown depends on the reader's clock, not the build's:
      // src/scripts/recency.ts redoes the decision from `data-year`.
      h('time', { dateTime: date, className: ['now-entry-date'], dataYear: date.slice(0, 4) }, [
        text(formatNowDate(date, locale)),
      ]),
      h('div', { className: ['now-entry-content'] }, node.children),
    ])
  },
}
