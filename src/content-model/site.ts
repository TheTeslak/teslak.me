/**
 * The site's view of its content: lookups, routes, lists and the link graph,
 * built once from the records `from-fs.ts` reads.
 *
 * Pure: no Astro, no Node. Every rule consumers would otherwise each repeat —
 * "one entry per slug in this locale, the physical translation wins", the
 * reading sequence, the find list's fallback source — lives here once.
 */
import type { SupportedLocale } from '../locales/config.ts'
import type { ArticleLinkGraph } from '../utils/link-graph.ts'
import type { ContentCollection, ContentRecord } from './record.ts'
import { supportedLocales } from '../locales/config.ts'
import {
  buildArticleStates,
  getArticleFallbackSource,
  getFallbackTargets,
} from '../utils/article-locales.ts'
import { getArticlePath } from '../utils/article-path.ts'
import { buildArticleLinkGraph } from '../utils/link-graph.ts'
import { isClipPost, isHiddenPost } from '../utils/post-visibility.ts'
import { contentPath } from './paths.ts'

/** The article lists by kind; `find` is the internal half of `/finds`. */
export type ListKind = 'blog' | 'note' | 'find'

/**
 * One emitted page: a physical translation or a fallback alias of one, with
 * every decision about it made here, so the page, the sitemap and the crawler
 * policy cannot disagree.
 */
export interface ContentRoute {
  collection: ContentCollection
  /** The locale the page is served in. */
  locale: SupportedLocale
  slug: string
  /** Where it is served: `/{locale}/{slug}` or `/{locale}/finds/{slug}`. */
  path: string
  /** The page it stands for: its own path, or its source's for an alias. */
  canonicalPath: string
  /** The translation the page renders. */
  record: ContentRecord
  isFallback: boolean
  /** Set on aliases: the locale whose file is shown. */
  fallbackSourceLocale?: SupportedLocale
  /** Listed in the sitemap and indexed: a physical translation that is indexable. */
  indexable: boolean
  /** The author lets training crawlers read the text (`open: true`), on every copy of it. */
  openToTraining: boolean
}

/**
 * What the Markdown component renderer needs (`<ArticleLinks>`,
 * `<TranslationStats>`): it runs under plain Node as well, so it receives this
 * through its plugin options instead of reading the disk.
 */
export interface ContentLookup {
  readonly records: readonly ContentRecord[]
  get: (
    collection: ContentCollection,
    locale: SupportedLocale,
    slug: string,
  ) => ContentRecord | undefined
}

/** An article made of others: `hub` opens it and names the parts, in reading order. */
export interface Compound {
  hub: ContentRecord
  parts: ContentRecord[]
}

/** A list entry. A compound article is one entry that carries its parts. */
export interface ListedRecord extends ContentRecord {
  parts?: ContentRecord[]
  /** When it last grew: the newest of its own date and its parts'. The list sorts by it. */
  listedAt?: Date
}

export interface Site extends ContentLookup {
  /**
   * The compound article `slug` opens or belongs to, as `locale` reads it.
   * Unpublished parts are left out unless the whole article is unpublished.
   */
  compoundFor: (slug: string, locale: SupportedLocale) => Compound | undefined
  /** The translations of a slug, in `supportedLocales` order. */
  bySlug: (collection: ContentCollection, slug: string) => ContentRecord[]
  /** Physical pages, then the cross-locale fallback aliases. */
  routes: (collection: ContentCollection) => ContentRoute[]
  /** Every article and find page the build emits. */
  allRoutes: () => ContentRoute[]
  /**
   * `blog` / `note`: visible articles readable in `locale`, one per slug (the
   * locale's own translation wins), linked in that locale, newest first. Parts
   * of a listed compound article are inside its entry, never entries themselves.
   * `find`: one per slug, read from the page `/{locale}/finds/{slug}` serves,
   * listed only when that page is visible.
   */
  listFor: (locale: SupportedLocale, kind: ListKind) => ListedRecord[]
  /** Which articles link to which (articles only; finds have no graph). */
  linkGraph: ArticleLinkGraph
  /** Parents above the title: frontmatter `backlink`, else the inferred ones. */
  backlinksFor: (record: ContentRecord, locale: SupportedLocale) => ContentRecord[]
  /** Visible articles that name `slug` in their `backlink`, linked in `locale`. */
  referencedBy: (slug: string, locale: SupportedLocale) => ContentRecord[]
}

export function sortByDateDesc(records: readonly ContentRecord[]): ContentRecord[] {
  return [...records].sort((a, b) => {
    const ad = a.data.date ? a.data.date.getTime() : 0
    const bd = b.data.date ? b.data.date.getTime() : 0
    return bd - ad
  })
}

/** Part slug → the slug of its compound article; throws on a structure no page could show. */
function readParts(articles: readonly ContentRecord[]): Map<string, string> {
  const hubOf = new Map<string, string>()
  const lists = new Map<string, string>()
  const slugs = new Set(articles.map((record) => record.slug))
  const hubs = articles.filter((record) => record.data.parts)
  const hubSlugs = new Set(hubs.map((record) => record.slug))
  for (const { slug, file, data } of hubs) {
    const parts = data.parts!
    const fail = (reason: string): never => {
      throw new Error(`[content] ${file}: ${reason}`)
    }
    // The language switch keeps the reader's part, so translations share one list.
    const list = parts.join(', ')
    if ((lists.get(slug) ?? list) !== list) fail('"parts" differs from another translation.')
    lists.set(slug, list)
    if (new Set(parts).size !== parts.length) fail('"parts" names an article twice.')
    for (const part of parts) {
      if (!slugs.has(part)) fail(`part "${part}" is not an article.`)
      if (hubSlugs.has(part)) fail(`part "${part}" has parts of its own.`)
      if ((hubOf.get(part) ?? slug) !== slug)
        fail(`part "${part}" already belongs to "${hubOf.get(part)}".`)
      hubOf.set(part, slug)
    }
  }
  return hubOf
}

function hasKind(record: ContentRecord, kind: 'blog' | 'note'): boolean {
  return record.data.type.split('+').includes(kind)
}

function compareSlug(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0
}

export function buildSite(records: readonly ContentRecord[]): Site {
  const key = (collection: ContentCollection, locale: string, slug: string) =>
    `${collection}:${locale}/${slug}`
  const byKey = new Map(
    records.map((record) => [key(record.collection, record.locale, record.slug), record]),
  )
  const get = (collection: ContentCollection, locale: SupportedLocale, slug: string) =>
    byKey.get(key(collection, locale, slug))

  const ofCollection = (collection: ContentCollection) =>
    records.filter((record) => record.collection === collection)
  const states = new Map(
    (['articles', 'finds'] as const).map((collection) => [
      collection,
      buildArticleStates(ofCollection(collection)),
    ]),
  )

  const articles = ofCollection('articles')
  const hubOf = readParts(articles)
  const visibleArticles = articles.filter((record) => record.visible)

  // The order of several parents follows the graph's input order: locales in
  // config order, files by name. The records' order is the reader's, so sort
  // before building the graph.
  const linkGraph = buildArticleLinkGraph(
    [...articles].sort(
      (a, b) =>
        supportedLocales.indexOf(a.locale) - supportedLocales.indexOf(b.locale) ||
        compareSlug(a.slug, b.slug),
    ),
  )

  const bySlug = (collection: ContentCollection, slug: string) =>
    supportedLocales.flatMap((locale) => get(collection, locale, slug) ?? [])

  const route = (
    record: ContentRecord,
    locale: SupportedLocale,
    fallbackSourceLocale?: SupportedLocale,
  ): ContentRoute => ({
    collection: record.collection,
    locale,
    slug: record.slug,
    path: contentPath(record.collection, locale, record.slug),
    canonicalPath: record.path,
    record,
    isFallback: !!fallbackSourceLocale,
    ...(fallbackSourceLocale ? { fallbackSourceLocale } : {}),
    indexable: !fallbackSourceLocale && record.indexable,
    openToTraining: record.data.open === true,
  })

  function routes(collection: ContentCollection): ContentRoute[] {
    const physical = ofCollection(collection).map((record) => route(record, record.locale))
    // Unambiguous source only (English preferred, otherwise a single routable
    // translation; ambiguity throws). Hidden drafts never spread.
    const aliases: ContentRoute[] = []
    for (const [slug, slugStates] of states.get(collection) ?? []) {
      for (const { target, source } of getFallbackTargets(slugStates)) {
        const record = get(collection, source, slug)
        if (!record) continue
        aliases.push(route(record, target, source))
      }
    }
    return [...physical, ...aliases]
  }

  function compoundFor(slug: string, locale: SupportedLocale): Compound | undefined {
    const read = (wanted: string) => {
      const record =
        get('articles', locale, wanted) ??
        articles.find((other) => other.slug === wanted && other.servedLocales.includes(locale))
      return record && { ...record, path: getArticlePath(locale, wanted) }
    }
    const hub = read(hubOf.get(slug) ?? slug)
    if (!hub?.data.parts) return undefined
    const parts = hub.data.parts
      .flatMap((part) => read(part) ?? [])
      .filter((part) => part.visible || !hub.visible)
    // A draft part of a published article is previewed on its own.
    if (!parts.length || ![hub, ...parts].some((record) => record.slug === slug)) return undefined
    return { hub, parts }
  }

  /** One visible article per slug served in `locale`, linked there. */
  function servedIn(locale: SupportedLocale, candidates: readonly ContentRecord[]) {
    return candidates
      .filter(
        (record) =>
          record.servedLocales.includes(locale) &&
          !(record.locale !== locale && get('articles', locale, record.slug)?.visible),
      )
      .map((record) => ({ ...record, path: getArticlePath(locale, record.slug) }))
  }

  function listFor(locale: SupportedLocale, kind: ListKind): ListedRecord[] {
    if (kind === 'find') {
      const listed: ContentRecord[] = []
      for (const [slug, slugStates] of states.get('finds') ?? []) {
        const own = slugStates.some((state) => state.locale === locale)
        const source = own
          ? locale
          : getArticleFallbackSource(
              locale,
              slugStates.filter((state) => state.routable).map((state) => state.locale),
            )
        const record = source && get('finds', source, slug)
        if (record && record.visible) listed.push(record)
      }
      return listed
    }
    const listed = servedIn(
      locale,
      visibleArticles.filter((record) => hasKind(record, kind)),
    ).flatMap((record): ListedRecord[] => {
      const compound = compoundFor(record.slug, locale)
      if (!compound?.hub.visible) return [record]
      if (compound.hub.slug !== record.slug) return []
      const { parts } = compound
      const newest = sortByDateDesc([record, ...parts])[0]
      return [{ ...record, parts, listedAt: newest.data.date, calendarDate: newest.calendarDate }]
    })
    const time = (record: ListedRecord) => (record.listedAt ?? record.data.date)?.getTime() ?? 0
    return listed.sort((a, b) => time(b) - time(a))
  }

  function backlinksFor(record: ContentRecord, locale: SupportedLocale): ContentRecord[] {
    const field =
      record.data.backlink ??
      (record.collection === 'articles' ? linkGraph.incomingLinks.get(record.slug) : undefined)
    if (!field) return []
    const slugs = [...new Set(Array.isArray(field) ? field : [field])]
    // Every article, drafts included: parents resolve against all articles,
    // so a hidden draft (`template`) is still a parent on the
    // pages it is served alongside. Locale rules still decide *where*.
    const results: ContentRecord[] = []
    for (const slug of slugs) {
      // Prefer the reader's locale, fall back to any served translation.
      const found =
        get('articles', locale, slug) ??
        articles.find((other) => other.slug === slug && other.servedLocales.includes(locale))
      if (found) results.push({ ...found, path: getArticlePath(locale, slug) })
      else if (!articles.some((other) => other.slug === slug))
        console.warn(`[content] backlink "${slug}" does not match any article.`)
    }
    return results
  }

  function referencedBy(slug: string, locale: SupportedLocale): ContentRecord[] {
    const referencing = visibleArticles.filter((record) => {
      const field = record.data.backlink
      if (!field) return false
      // Clips and hidden posts are reachable by URL but do not advertise
      // themselves as "referenced by" anywhere.
      if (isClipPost(record.data.type) || isHiddenPost(record.data.type)) return false
      return (Array.isArray(field) ? field : [field]).includes(slug)
    })
    return sortByDateDesc(servedIn(locale, referencing))
  }

  return {
    records,
    get,
    bySlug,
    compoundFor,
    routes,
    allRoutes: () => [...routes('articles'), ...routes('finds')],
    listFor,
    linkGraph,
    backlinksFor,
    referencedBy,
  }
}
