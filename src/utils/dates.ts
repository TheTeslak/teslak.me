/**
 * Display dates, shared by the server components and the browser search.
 *
 * `MMM D` / `MMM D, YYYY` in English, `D MMM` / `D MMM YYYY` elsewhere, then
 * `.replace('.', '')` — which strips the *first* dot only. The month
 * abbreviations are dayjs 1.11.23's `monthsShort` tables, kept as data: `Intl`
 * produces different ones (ru "март" vs "мар.", de "Mär" vs "März"). Russian
 * uses the *format* (genitive) table, because every pattern above has `D`
 * before `MMM`.
 *
 * Imports nothing but the locale config and `recency.ts`, so it is safe in
 * client bundles.
 */
import type { SupportedLocale } from '../locales/config.ts'
import { defaultLocale, isSupportedLocale } from '../locales/config.ts'
import { showsYear } from './recency.ts'

const MONTHS_SHORT: Record<SupportedLocale, string[]> = {
  en: 'Jan_Feb_Mar_Apr_May_Jun_Jul_Aug_Sep_Oct_Nov_Dec'.split('_'),
  ru: 'янв._февр._мар._апр._мая_июня_июля_авг._сент._окт._нояб._дек.'.split('_'),
  es: 'ene_feb_mar_abr_may_jun_jul_ago_sep_oct_nov_dic'.split('_'),
  pt: 'jan_fev_mar_abr_mai_jun_jul_ago_set_out_nov_dez'.split('_'),
  de: 'Jan._Feb._März_Apr._Mai_Juni_Juli_Aug._Sept._Okt._Nov._Dez.'.split('_'),
  fr: 'janv._févr._mars_avr._mai_juin_juil._août_sept._oct._nov._déc.'.split('_'),
}

/**
 * The calendar date an entry was authored on, as a local-midnight `Date` whose
 * `getFullYear()`/`getMonth()`/`getDate()` are safe to read in any time zone.
 *
 * - A `YYYY-MM-DD` string (or the date part of an ISO string) is taken
 *   literally.
 * - A `Date` is an instant — the content schema coerces frontmatter to one,
 *   at UTC midnight for a date-only value — so its *UTC* date is the calendar
 *   date. Reading local components instead would show Dec 31 for `2026-01-01`
 *   west of Greenwich, and put the post in the previous year's group.
 *
 * Every display and grouping path goes through here, so the build, the dev
 * server and the browser search agree whatever `TZ` they run under.
 */
export function parseDisplayDate(value: string | Date): Date {
  if (typeof value === 'string') {
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/)
    if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  }
  const instant = value instanceof Date ? value : new Date(value)
  return new Date(instant.getUTCFullYear(), instant.getUTCMonth(), instant.getUTCDate())
}

/**
 * `onlyDate: true` (lists) never shows the year; otherwise the year appears
 * only when it differs from the current one (`now`).
 * The build decides with its own clock; `src/scripts/recency.ts` decides
 * again in the browser.
 */
export function formatDate(
  value: string | Date | undefined,
  onlyDate = true,
  locale: string = defaultLocale,
  now: Date = new Date(),
): string {
  if (!value) return ''
  const resolved: SupportedLocale = isSupportedLocale(locale) ? locale : defaultLocale
  const date = parseDisplayDate(value)
  if (Number.isNaN(date.getTime())) return ''

  const includeYear = !onlyDate && showsYear(date.getFullYear(), now)
  const month = MONTHS_SHORT[resolved][date.getMonth()]
  const day = date.getDate()
  const year = date.getFullYear()

  const formatted =
    resolved === 'en'
      ? includeYear
        ? `${month} ${day}, ${year}`
        : `${month} ${day}`
      : includeYear
        ? `${day} ${month} ${year}`
        : `${day} ${month}`
  return formatted.replace('.', '')
}
