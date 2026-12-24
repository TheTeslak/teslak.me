/**
 * Server-only: UI strings (Fluent, read from disk), reading durations and the
 * other build-time formatting. Browser code takes paths from
 * `./locale-paths.ts`; ESLint keeps it from importing this module.
 */
import type { SupportedLocale } from '../locales/config.ts'
import type { MessageKey, MessageVars } from '../locales/messages.ts'
import {
  defaultLocale,
  getLanguageTag,
  isSupportedLocale,
  localeConfig,
  supportedLocales,
} from '../locales/config.ts'
import { translate } from '../locales/messages.ts'

export { defaultLocale, getLanguageTag, isSupportedLocale, localeConfig, supportedLocales }
export type { MessageKey, SupportedLocale }

// ---------------------------------------------------------------------------
// Messages: Fluent (src/locales/<locale>.ftl), with the per-locale fallback
// order from the config.
// ---------------------------------------------------------------------------

export function makeT(locale: SupportedLocale) {
  return (key: MessageKey, vars?: MessageVars): string => translate(locale, key, vars)
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

// One implementation for the server and the browser search: `./dates.ts`.
export { formatDate } from './dates.ts'

// 🌱: decided again in the browser (`src/scripts/recency.ts`), see `./recency.ts`.
export { isRecentPost } from './recency.ts'

// ---------------------------------------------------------------------------
// Reading duration
// ---------------------------------------------------------------------------

export function parseReadingMinutes(duration: unknown): number | undefined {
  if (typeof duration === 'number' && Number.isFinite(duration))
    return Math.max(1, Math.round(duration))
  if (typeof duration === 'string') {
    const match = duration.trim().match(/^(\d+)(?:\s*min)?$/i)
    if (match) return Math.max(1, Number.parseInt(match[1], 10))
  }
  return undefined
}

export function formatReadingDuration(
  duration: unknown,
  locale: SupportedLocale = defaultLocale,
): string | undefined {
  const minutes = parseReadingMinutes(duration)
  if (minutes == null) return undefined
  return `${minutes} ${localeConfig[locale].minuteAbbreviation}`
}

export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
      .replace(/^https?:\/\//, '')
      .split('/')[0]
      .replace(/^www\./, '')
  }
}
