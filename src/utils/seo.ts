/**
 * Everything a page says about itself in `<head>`: title, description,
 * robots, canonical and hreflang links, Open Graph and `article:*` values,
 * and the JSON-LD. Pure, so the policies are unit-tested; Seo.astro renders
 * the result. tests/dist/seo.test.ts checks the built pages against it.
 */
import type { SupportedLocale } from '../locales/config.ts'
import type { PageMeta } from './page-meta.ts'
import { getFeedName } from '../locales/config.ts'
import { defaultLocale, getLanguageTag, localeConfig, makeT, supportedLocales } from './i18n.ts'
import { isLocaleRootPath, setPathLocale } from './locale-paths.ts'
import { isFindPost } from './post-visibility.ts'
import { absoluteUrl, getCanonicalUrl, siteOrigin } from './site.ts'

export interface SeoInput {
  /** Public path: no `.html`, no trailing slash (`/` for the root). */
  path: string
  locale: SupportedLocale
  title?: string
  description?: string
  image?: string
  /** An article or find page, dated or not. */
  isArticle?: boolean
  /** A find page: `Article` rather than `BlogPosting` in the JSON-LD. */
  isFind?: boolean
  isNotFound?: boolean
  originalLocale?: SupportedLocale
  availableLocales?: SupportedLocale[]
  meta?: PageMeta
}

export const siteName = 'Teslak'

/** The article about the author, in every locale: what `article:author` points to. */
const PROFILE_SLUG = 'who-is-teslak'

const person = {
  '@type': 'Person',
  name: siteName,
  url: siteOrigin,
  image: `${siteOrigin}/avatar.avif`,
  sameAs: [
    'https://github.com/theTeslak',
    'https://t.me/Teslak',
    'https://t.me/TesNot',
    'https://t.me/Tes404',
  ],
}

function optionalString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function toIsoDate(value: unknown) {
  if (!value) return undefined
  const date = new Date(value as string | Date)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

/** Directives that say whether to index or follow; the policy owns those. */
const INDEXING_DIRECTIVES = new Set(['all', 'none', 'index', 'noindex', 'follow', 'nofollow'])

/**
 * `noindex, nofollow` plus whatever else frontmatter `robots` asks for
 * (`max-image-preview:large`, `noarchive`): an author's directive can add to
 * the restriction but never lift it.
 */
function restrictedRobots(explicitRobots?: string) {
  const extra = (explicitRobots ?? '')
    .split(',')
    .map((directive) => directive.trim())
    .filter((directive) => directive && !INDEXING_DIRECTIVES.has(directive.toLowerCase()))
  return ['noindex', 'nofollow', ...new Set(extra)].join(', ')
}

/** `<` as `\u003c`: a title containing `</script>` must not end the element. */
export function jsonLdText(value: unknown) {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

export function pageSeo(input: SeoInput) {
  const {
    path,
    locale: currentLocale,
    title,
    description,
    image,
    isArticle: isArticlePage = false,
    isFind = false,
    isNotFound = false,
    originalLocale,
    availableLocales = [],
    meta,
  } = input
  const t = makeT(currentLocale)
  const locSiteName = localeConfig[currentLocale].siteName
  const contentLocale: SupportedLocale = meta?.lang ?? currentLocale
  // Dated: only then is it an `og:type` article with JSON-LD and dates.
  const isArticle = isArticlePage && !!meta?.date

  const rawTitle = optionalString(title) || locSiteName
  const resolvedTitle =
    rawTitle === locSiteName || rawTitle.includes(locSiteName) || rawTitle.includes(siteName)
      ? rawTitle
      : `${rawTitle} · ${locSiteName}`

  const resolvedDescription =
    optionalString(description) ||
    optionalString(meta?.description) ||
    optionalString(meta?.excerpt) ||
    t('meta-description')

  // The route decides: an alias stands for its source's physical page.
  const canonicalPath = meta?.canonicalPath ?? path
  const canonicalUrl = getCanonicalUrl(canonicalPath)

  // An explicit `image` wins; every other page shares the universal card.
  const resolvedImage = absoluteUrl(optionalString(image)) || `${siteOrigin}/og.jpg`
  const resolvedImageType = (() => {
    const file = resolvedImage.toLowerCase().split(/[?#]/)[0]
    if (file.endsWith('.jpg') || file.endsWith('.jpeg')) return 'image/jpeg'
    if (file.endsWith('.webp')) return 'image/webp'
    return 'image/png'
  })()

  // An article or find page, dated or not, lists only its real (indexable)
  // translations: naming every locale would point at URLs never built.
  const hreflangLocales: SupportedLocale[] = isArticlePage
    ? availableLocales
    : [...supportedLocales]
  const hreflangLinks = hreflangLocales.map((locale) => ({
    hreflang: getLanguageTag(locale),
    href: `${siteOrigin}${setPathLocale(path, locale)}`,
  }))
  let xDefaultPath = isLocaleRootPath(path) ? '/' : setPathLocale(path, defaultLocale)
  if (isArticle && availableLocales.includes(defaultLocale))
    xDefaultPath = setPathLocale(path, defaultLocale)
  else if (isArticle && availableLocales.length > 0)
    xDefaultPath = setPathLocale(path, availableLocales[0])
  else if (originalLocale) xDefaultPath = setPathLocale(path, originalLocale)

  // The route's indexability, not the date: an undated page is a public URL
  // that must still say noindex.
  const robots = (() => {
    if (isNotFound) return 'noindex, follow'
    if (!meta) return undefined
    const explicitRobots = optionalString(meta.robots)
    if (meta.indexable) return explicitRobots
    // An alias is never indexed but leads to the original, unless it shows a draft.
    if (meta.isFallback && !meta.draft) return 'noindex, follow'
    // The author's own `noindex` on a page the policy would index.
    if (meta.eligible) return explicitRobots
    return restrictedRobots(explicitRobots)
  })()

  const isProfilePage =
    isArticle &&
    (canonicalPath.split('/').filter(Boolean).at(-1) === PROFILE_SLUG || meta?.profile === true)

  const schemaOrg = (() => {
    if (isNotFound) return undefined

    if (isLocaleRootPath(path)) {
      return [
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          url: siteOrigin,
          name: siteName,
          inLanguage: getLanguageTag(currentLocale),
          publisher: person,
        },
        {
          '@context': 'https://schema.org',
          ...person,
        },
      ]
    }

    if (!isArticle) return undefined

    const datePublished = toIsoDate(meta?.date)
    const dateModified = toIsoDate(meta?.updated) || datePublished

    if (isProfilePage) {
      return {
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        mainEntity: { ...person, description: resolvedDescription },
        inLanguage: getLanguageTag(contentLocale),
        datePublished,
        dateModified,
      }
    }

    return {
      '@context': 'https://schema.org',
      '@type': isFind || isFindPost(meta?.type) ? 'Article' : 'BlogPosting',
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
      headline: optionalString(meta?.title),
      description: resolvedDescription,
      image: [resolvedImage],
      datePublished,
      dateModified,
      author: person,
      publisher: person,
      inLanguage: getLanguageTag(contentLocale),
    }
  })()

  const articlePublished = isArticle ? toIsoDate(meta?.date) : undefined
  const articleModified = isArticle ? toIsoDate(meta?.updated) || articlePublished : undefined
  const articleTags: string[] =
    isArticle && meta?.tags ? meta.tags.filter((tag) => !!tag.trim()) : []

  const ogLocale = localeConfig[isArticle ? contentLocale : currentLocale].ogLocale
  const ogLocaleAlternates = hreflangLocales
    .filter((locale) => locale !== (isArticle ? contentLocale : currentLocale))
    .map((locale) => localeConfig[locale].ogLocale)

  return {
    title: resolvedTitle,
    description: resolvedDescription,
    robots,
    /** The 404 page has no canonical, hreflang or JSON-LD. */
    isNotFound,
    canonicalUrl,
    hreflangLinks,
    xDefaultUrl: `${siteOrigin}${xDefaultPath}`,
    ogType: isArticle ? 'article' : 'website',
    image: resolvedImage,
    imageType: resolvedImageType,
    ogLocale,
    ogLocaleAlternates,
    articlePublished,
    articleModified,
    // Open Graph wants a profile URL here, not a name.
    articleAuthor: isArticle ? `${siteOrigin}/${contentLocale}/${PROFILE_SLUG}` : undefined,
    articleTags,
    feedName: getFeedName(currentLocale),
    feedTitle: localeConfig[currentLocale].feedTitle,
    schemaOrg,
  }
}
