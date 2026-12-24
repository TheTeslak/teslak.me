/**
 * Where content lives on disk and where it is served: the one place that maps
 * a file to its identity (`collection`, `locale`, `slug`) and an identity to
 * its public path. The routes, the content model, the Markdown renderer and
 * the Node scripts all ask here. Pure; relative imports only.
 */
import type { SupportedLocale } from '../locales/config.ts'
import { isSupportedLocale } from '../locales/config.ts'
import { getArticlePath } from '../utils/article-path.ts'
import { getFindPath } from '../utils/find-path.ts'

export type ContentCollection = 'articles' | 'finds'

/**
 * Article slugs that would shadow a page of the site under `/{locale}/`.
 * `toRecord` rejects them, so neither adapter can produce one.
 */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'articles',
  'notes',
  'now',
  'photos',
  'projects',
  'finds',
  '404',
  'index',
])

/** `/{locale}/{slug}` for an article, `/{locale}/finds/{slug}` for a find. */
export function contentPath(collection: ContentCollection, locale: SupportedLocale, slug: string) {
  return collection === 'finds' ? getFindPath(locale, slug) : getArticlePath(locale, slug)
}

/** A static page (`src/content/pages/<locale>/<page>.md`): `home` is the locale root. */
export function staticPagePath(locale: SupportedLocale, page: string) {
  return page === 'home' ? `/${locale}` : `/${locale}/${page}`
}

export type ContentFile =
  | { collection: ContentCollection; locale: SupportedLocale; slug: string }
  | { collection: 'pages'; locale: SupportedLocale; slug: string }

const FILE_RE = /(?:^|[\\/])content[\\/](articles|finds|pages)[\\/]([a-z]{2})[\\/]([^\\/]+)\.md$/

/** `…/src/content/<collection>/<locale>/<slug>.md` → its identity, or undefined. */
export function contentFile(path: string): ContentFile | undefined {
  const match = FILE_RE.exec(path)
  if (!match || !isSupportedLocale(match[2])) return undefined
  const [, collection, locale, slug] = match
  return { collection: collection as ContentFile['collection'], locale, slug }
}

/** The public path of a content file's page in `locale` (any collection). */
export function pathOf(file: ContentFile, locale: SupportedLocale = file.locale) {
  return file.collection === 'pages'
    ? staticPagePath(locale, file.slug)
    : contentPath(file.collection, locale, file.slug)
}
