/**
 * Locale-aware URL paths: which locale a path is in, and the same page in
 * another one. Runs in the browser too (language selector, 404 page), so it
 * imports only the locale config — never the Fluent messages in `./i18n.ts`.
 */
import type { SupportedLocale } from '../locales/config.ts'
import {
  defaultLocale,
  isSupportedLocale,
  localeSegmentPattern,
  supportedLocales,
} from '../locales/config.ts'

const localePrefixRE = new RegExp(`^/(${localeSegmentPattern})(?=/|$)`)

export function getLocaleFromPath(path: string): SupportedLocale {
  const match = path.match(localePrefixRE)
  return match && isSupportedLocale(match[1]) ? match[1] : defaultLocale
}

export function isLocaleRootPath(path: string) {
  const normalizedPath = path.replace(/\/+$/, '') || '/'
  return (
    normalizedPath === '/' || supportedLocales.some((locale) => normalizedPath === `/${locale}`)
  )
}

export function setPathLocale(path: string, locale: SupportedLocale): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`

  if (localePrefixRE.test(normalizedPath))
    return normalizedPath.replace(localePrefixRE, `/${locale}`)

  if (normalizedPath === '/') return `/${locale}`

  return `/${locale}${normalizedPath}`
}

export function localePath(currentLocale: SupportedLocale, path = '') {
  if (!path) return `/${currentLocale}`
  if (/^(?:https?:|mailto:|#)/.test(path)) return path
  const clean = path.startsWith('/') ? path : `/${path}`
  const explicitLocale = clean.split('/')[1]
  if (isSupportedLocale(explicitLocale)) return clean
  return `/${currentLocale}${clean}`
}

/**
 * Whether `path` (localised like `localePath`) is the page at `currentPath`.
 * Exact match only, trailing slashes aside: an article does not mark Notes
 * as current.
 */
export function isCurrentPage(currentPath: string, locale: SupportedLocale, path: string) {
  const normalize = (value: string) => value.replace(/\/+$/, '') || '/'
  return normalize(currentPath) === normalize(localePath(locale, path))
}
