import type { SupportedLocale } from '../locales/config.ts'

/**
 * Find-page URLs. Pure, so the content model (`src/content-model/record.ts`)
 * and the components share them under Astro and plain Node alike.
 */
export function getFindPath(locale: SupportedLocale, slug: string): string {
  return `/${locale}/finds/${slug}`
}
