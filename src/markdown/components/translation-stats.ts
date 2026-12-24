/**
 * `<TranslationStats />`: how many of the published articles exist in each
 * locale, computed from the article records so the numbers always match.
 */
import type { Element, Properties } from 'hast'
import type { ContentLookup } from '../../content-model/site.ts'
import type { SupportedLocale } from '../../locales/config.ts'
import type { MarkdownComponent } from '../component.ts'
import { localeConfig, supportedLocales } from '../../locales/config.ts'
import { h, text } from '../hast.ts'

interface LocaleStat {
  locale: SupportedLocale
  name: string
  count: number
  total: number
  percentage: number
}

function getTranslationStats(content: ContentLookup | undefined): LocaleStat[] {
  const physical = (content?.records ?? []).filter(
    (record) => record.collection === 'articles' && record.visible,
  )
  const total = new Set(physical.map((a) => a.slug)).size
  return total === 0
    ? []
    : supportedLocales
        .map((locale) => {
          const count = physical.filter((a) => a.locale === locale).length
          return {
            locale,
            name: localeConfig[locale].nativeName,
            count,
            total,
            percentage: Math.round((count / total) * 100),
          }
        })
        .sort((a, b) => b.percentage - a.percentage)
}

// Shown in place of the language name while a row is hovered.
const LOCALE_GREETINGS: Record<SupportedLocale, { flag: string; greeting: string }> = {
  en: { flag: '🇺🇸', greeting: 'Hello!' },
  ru: { flag: '🇷🇺', greeting: 'Привет!' },
  es: { flag: '🇪🇸', greeting: '¡Hola!' },
  pt: { flag: '🇧🇷', greeting: 'Olá!' },
  de: { flag: '🇩🇪', greeting: 'Hallo!' },
  fr: { flag: '🇫🇷', greeting: 'Bonjour!' },
}

const RING_RADIUS = 16
const RING_LENGTH = 2 * Math.PI * RING_RADIUS

/** The language name; the other rows swap it for a greeting on hover. */
function languageName(item: LocaleStat, isCurrent: boolean): Element {
  const name = h(
    'span',
    {
      className: [
        'translation-name',
        'font-sans',
        'font-medium',
        'whitespace-nowrap',
        ...(isCurrent ? [] : ['is-hoverable']),
      ],
    },
    [text(item.name)],
  )
  const stage = { className: ['translation-stage', 'min-w-0'] }
  if (isCurrent) return h('span', stage, [name])

  const { flag, greeting } = LOCALE_GREETINGS[item.locale]
  return h('span', stage, [
    name,
    h(
      'span',
      {
        className: [
          'translation-greeting',
          'font-sans',
          'font-medium',
          'whitespace-nowrap',
          'flex',
          'items-center',
          'gap-1.5',
        ],
        ariaHidden: 'true',
      },
      [
        h('span', { className: ['translation-flag', 'text-base', 'leading-none'] }, [text(flag)]),
        h('span', {}, [text(greeting)]),
      ],
    ),
  ])
}

/** The share as an arc over a faint full circle; the dot marks the current or hovered row. */
function progressRing(percentage: number, isCurrent: boolean): Element {
  const circle = {
    cx: '18',
    cy: '18',
    r: String(RING_RADIUS),
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '3.5',
  }
  return h(
    'svg',
    {
      className: ['w-5', 'h-5', 'flex-shrink-0'],
      viewBox: '0 0 36 36',
      style: 'transform: rotate(-90deg)',
      ariaHidden: 'true',
    },
    [
      h('circle', { ...circle, opacity: '0.15' }),
      h('circle', {
        className: ['transition-all', 'duration-300', 'ease-out'],
        ...circle,
        'stroke-linecap': 'round',
        'stroke-dasharray': String(RING_LENGTH),
        'stroke-dashoffset': String(RING_LENGTH - (RING_LENGTH * percentage) / 100),
      }),
      h('circle', {
        cx: '18',
        cy: '18',
        r: '4.5',
        fill: 'currentColor',
        className: [
          'transition-opacity',
          'duration-200',
          'pointer-events-none',
          ...(isCurrent ? ['current-dot'] : ['opacity-0', 'group-hover:opacity-100']),
        ],
      }),
    ],
  )
}

/**
 * The other rows are real links to this page in that locale, so they work
 * without JavaScript; src/scripts/translation-stats.ts sets the `site-locale`
 * cookie and carries the query and hash on click. The current row is not a
 * control: no `href`, so not focusable, and `aria-disabled`.
 */
function renderRow(item: LocaleStat, isCurrent: boolean, href: string): Element {
  const label = `${item.name} (${item.percentage}%)`
  const { languageTag } = localeConfig[item.locale]
  const rowProps: Properties = isCurrent
    ? { role: 'link', ariaDisabled: 'true', ariaCurrent: 'true', ariaLabel: label }
    : {
        href,
        hrefLang: languageTag,
        lang: languageTag,
        ariaLabel: label,
        dataLocaleSwitch: item.locale,
      }
  return h(
    'a',
    {
      ...rowProps,
      className: [
        'translation-stats-item',
        'group',
        'relative',
        'pl-4',
        'pr-5',
        'py-3',
        'flex',
        'items-center',
        'justify-between',
        'text-left',
        'outline-none',
        'select-none',
        ...(isCurrent ? ['is-current', 'cursor-default'] : ['is-clickable', 'cursor-pointer']),
      ],
    },
    [
      languageName(item, isCurrent),
      h('span', { className: ['flex', 'items-center', 'gap-3'] }, [
        h(
          'span',
          {
            className: [
              'font-sans',
              'font-normal',
              'text-right',
              'opacity-70',
              'transition-opacity',
              ...(isCurrent ? [] : ['group-hover:opacity-100']),
            ],
          },
          [text(`${item.percentage}%`)],
        ),
        h(
          'span',
          { className: ['w-5', 'h-5', 'flex-shrink-0', 'flex', 'items-center', 'justify-center'] },
          [progressRing(item.percentage, isCurrent)],
        ),
      ]),
    ],
  )
}

function renderSite(
  stats: LocaleStat[],
  locale: SupportedLocale,
  pagePath: (locale: SupportedLocale) => string,
): Element {
  return h(
    'div',
    {
      className: [
        'translation-stats',
        'grid',
        'grid-cols-1',
        'md:grid-cols-3',
        'gap-[2px]',
        'my-6',
      ],
      role: 'region',
      ariaLabel: 'Translation completeness',
      dataTranslationStats: '',
    },
    stats.map((item) => renderRow(item, item.locale === locale, pagePath(item.locale))),
  )
}

export const translationStats: MarkdownComponent = {
  tag: 'translationstats',
  needsContent: true,
  render(_node, ctx) {
    const stats = getTranslationStats(ctx.content)
    if (!stats.length) return undefined
    if (ctx.mode === 'feed') {
      return h(
        'ul',
        { className: ['translation-stats'] },
        stats.map((item) => h('li', {}, [text(`${item.name}: ${item.percentage}%`)])),
      )
    }
    return renderSite(stats, ctx.locale, ctx.pagePath)
  },
}
