import type { SupportedLocale } from '../locales/config.ts'

/** Public article URLs live directly under the locale: `/{locale}/{slug}`. */
export function getArticlePath(locale: SupportedLocale, slug: string) {
  return `/${locale}/${slug}`
}
