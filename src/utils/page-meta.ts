import type { ArticleType } from '../content-model/record.ts'
import type { SupportedLocale } from '../locales/config.ts'

/**
 * What `Default.astro` needs to know about an article or find page for its
 * head (description, robots, JSON-LD, `article:*` meta) — explicit fields,
 * not the raw frontmatter, so a misspelt key does not compile. Built by
 * `ArticlePage.astro` from the entry and its route; other pages pass none.
 */
export interface PageMeta {
  /** The language the text is written in (not the locale it is served in). */
  lang: SupportedLocale
  title: string
  type: ArticleType
  description?: string
  /** Description fallback after `description`. */
  excerpt?: string
  date?: Date
  updated?: Date
  tags?: string[]
  /** Frontmatter `robots`, written as given. */
  robots?: string
  /** `draft: true` or a draft type: `noindex, nofollow` whatever else holds. */
  draft: boolean
  /** The route's `canonicalPath`: the source's physical page on an alias. */
  canonicalPath: string
  /** The route is a cross-locale fallback alias. */
  isFallback: boolean
  /** The route's `indexable`: a physical, indexable translation. */
  indexable: boolean
  /** The record's `eligible` policy: false forces `noindex, nofollow`. */
  eligible: boolean
  /** `profile: true`: JSON-LD `ProfilePage` instead of `BlogPosting`. */
  profile: boolean
}
