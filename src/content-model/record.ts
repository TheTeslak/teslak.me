/**
 * The one shape every consumer of articles and finds reads: pages, lists,
 * feeds, sitemap, search index and the Markdown component renderer.
 *
 * A `ContentRecord` carries three things and nothing else:
 *
 * - the validated frontmatter, untouched (`data`), and the canonical body;
 * - the normalised extras, computed once instead of by each consumer (title,
 *   excerpt, reading time, image, tags, calendar date);
 * - the computed policy (`visible`, `routable`, `indexable` and the locale
 *   sets that follow from them). Nobody downstream re-derives a policy from
 *   frontmatter fields.
 *
 * Pure: no Astro, no Node. `from-fs.ts` finds the files and hands the parsed
 * sources here; pages (`from-astro.ts`) and the Node scripts both read its
 * records.
 */
import type { SupportedLocale } from '../locales/config.ts'
import type { ArticleLocaleState } from '../utils/article-locales.ts'
import type { ArticleFrontmatter } from '../utils/content-schema.ts'
import type { ContentCollection } from './paths.ts'
import {
  buildArticleStates,
  getArticleServedLocales,
  getIndexableLocales,
  getPageLocales,
} from '../utils/article-locales.ts'
import { normalizeArticleContent } from '../utils/article-normalization.ts'
import { parseDisplayDate } from '../utils/dates.ts'
import {
  isPostEligible,
  isPostIndexable,
  isPostRoutable,
  isPostVisible,
} from '../utils/post-visibility.ts'
import { contentPath, RESERVED_SLUGS } from './paths.ts'

export type { ContentCollection }
export type ArticleType = ArticleFrontmatter['type']

/** What an adapter reads from one file: `<collection>/<locale>/<slug>.md`. */
export interface ContentSource {
  collection: ContentCollection
  locale: SupportedLocale
  slug: string
  /** Frontmatter already validated by `articleSchema`. */
  data: ArticleFrontmatter
  /** The Markdown body as the adapter got it; normalised by `canonicalBody`. */
  body: string
  /** Project-relative path of the file (`src/content/articles/en/x.md`). */
  file: string
}

export interface ContentRecord {
  collection: ContentCollection
  /** `<locale>/<slug>`, the content collection entry id. */
  id: string
  locale: SupportedLocale
  slug: string
  file: string
  /** The physical page: `/{locale}/{slug}` or `/{locale}/finds/{slug}`. */
  path: string

  /** Validated frontmatter, untouched. */
  data: ArticleFrontmatter
  /** Canonical body (see `canonicalBody`). */
  body: string

  // --- Normalised extras --------------------------------------------------
  /** `data.title`, or the slug. */
  title: string
  /** Frontmatter `excerpt`, else the body's opening text. */
  excerpt?: string
  /** Reading time in minutes: frontmatter `duration`, else estimated. */
  duration?: number
  /** Explicit social image only; pages fall back to `/og.jpg`. */
  image?: string
  /** `tags` (or `hashtags`) without the leading `#`. */
  tags?: string[]
  /** The authored calendar date as local midnight (`parseDisplayDate`). */
  calendarDate?: Date

  // --- Computed policy (README "Who sees what") ----------------------------
  /** Lists and search. */
  visible: boolean
  /** Gets fallback aliases in other locales. */
  routable: boolean
  /** Feeds, sitemap, `index` robots. */
  indexable: boolean
  /**
   * Indexable but for its own `robots`. When false the page must carry
   * `noindex, nofollow`, which a frontmatter `robots` cannot lift.
   */
  eligible: boolean
  /** Locales where this physical translation is reachable (own page or alias). */
  servedLocales: SupportedLocale[]
  /** Locales with an indexable physical translation of this slug (hreflang). */
  availableLocales: SupportedLocale[]
  /** Every locale in which a page for this slug was emitted (language switch). */
  pageLocales: SupportedLocale[]
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * Astro's Markdown loader hands over `content.trim()`; parseFrontmatter keeps the
 * newline after the closing `---` and the file's final newline. Both adapters
 * go through here, so the excerpt, the reading time and the link graph see the
 * same text whichever reader produced it.
 */
export function canonicalBody(body: string): string {
  return body.trim()
}

/**
 * One file → one record, given the locale states of its slug within its
 * collection (the translations it shares a slug with).
 */
export function toRecord(
  source: ContentSource,
  states: readonly ArticleLocaleState[],
): ContentRecord {
  const { collection, locale, slug, data, file } = source
  if (data.lang !== locale)
    throw new Error(`[frontmatter] ${file}: lang must match its "${locale}" directory.`)
  if (!SLUG_RE.test(slug))
    throw new Error(`[frontmatter] ${file}: slug must be lowercase kebab-case.`)
  if (collection === 'articles' && RESERVED_SLUGS.has(slug))
    throw new Error(`[content] ${file}: "${slug}" is a page of the site; choose another slug.`)
  // Finds are English originals; other locales reach them through aliases.
  if (collection === 'finds' && locale !== 'en')
    throw new Error(`[content] ${file}: finds are written in English (finds/en/).`)

  const body = canonicalBody(source.body)
  const normalized = normalizeArticleContent(data, body, slug)
  return {
    collection,
    id: `${locale}/${slug}`,
    locale,
    slug,
    file,
    path: contentPath(collection, locale, slug),
    data,
    body,
    title: normalized.title,
    excerpt: normalized.excerpt,
    duration: normalized.duration,
    image: normalized.image,
    tags: normalized.tags,
    calendarDate: data.date ? parseDisplayDate(data.date) : undefined,
    visible: isPostVisible(data),
    routable: isPostRoutable(data),
    indexable: isPostIndexable(data),
    eligible: isPostEligible(data),
    servedLocales: getArticleServedLocales(locale, states),
    availableLocales: getIndexableLocales(states),
    pageLocales: getPageLocales(states),
  }
}

/**
 * Every source → its record, in input order. Locale states are built per
 * collection: a find and an article may share a slug without being
 * translations of each other.
 */
export function toRecords(sources: readonly ContentSource[]): ContentRecord[] {
  const statesByCollection = new Map(
    (['articles', 'finds'] as const).map((collection) => [
      collection,
      buildArticleStates(sources.filter((source) => source.collection === collection)),
    ]),
  )
  return sources.map((source) =>
    toRecord(source, statesByCollection.get(source.collection)?.get(source.slug) ?? []),
  )
}
