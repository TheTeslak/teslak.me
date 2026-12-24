/**
 * The sitemap's XML from its entries: which URLs form one hreflang group and
 * what each `<url>` says. Pure, so the grouping is unit-tested;
 * `scripts/generate-seo.ts` collects the entries from the content model.
 */
import type { ContentRoute } from '../../src/content-model/site.ts'
import type { SupportedLocale } from '../../src/locales/config.ts'
import { defaultLocale, getLanguageTag, supportedLocales } from '../../src/locales/config.ts'
import { siteOrigin } from '../../src/utils/site.ts'

export interface SitemapEntry {
  path: string
  groupKey: string
  locale?: SupportedLocale
  isArticle: boolean
  /** A find page: the sitemap gives it page priority, not article priority. */
  isFind?: boolean
  /** An editorial date, or nothing: a file's mtime would say "changed" on every fresh checkout. */
  lastmod?: string
}

/** The locale homes' group: the one whose x-default is the neutral `/`. */
const HOME_GROUP = 'page:home'

/**
 * `section` is `''` for the locale home or `/articles`, `/now`, … The keys are
 * namespaced by kind: an article may be called `home` (only the real section
 * names are reserved), and it is no translation of the locale homes.
 */
export function sectionEntry(
  locale: SupportedLocale,
  section: string,
  lastmod?: string,
): SitemapEntry {
  return {
    path: `/${locale}${section}`,
    groupKey: section ? `page:${section.slice(1)}` : HOME_GROUP,
    locale,
    isArticle: false,
    lastmod,
  }
}

export function routeEntry(route: ContentRoute, lastmod?: string): SitemapEntry {
  const isFind = route.collection === 'finds'
  return {
    path: route.path,
    // An article and a find that happen to share a slug are not translations
    // of each other either.
    groupKey: `${isFind ? 'find' : 'article'}:${route.slug}`,
    locale: route.locale,
    isArticle: true,
    isFind,
    lastmod,
  }
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function absoluteUrl(path: string) {
  return new URL(path, siteOrigin).toString()
}

/** The `hreflang` alternates of one entry, x-default last. */
export function alternateLinks(entry: SitemapEntry, groups: Map<string, SitemapEntry[]>) {
  // hreflang describes real indexable translations, never convenience alias URLs.
  const group = groups.get(entry.groupKey) || []
  const localizedEntries = group
    .filter((item): item is SitemapEntry & { locale: SupportedLocale } => !!item.locale)
    .sort((a, b) => supportedLocales.indexOf(a.locale) - supportedLocales.indexOf(b.locale))

  const links: { hreflang: string; href: string }[] = localizedEntries.map((item) => ({
    hreflang: getLanguageTag(item.locale),
    href: absoluteUrl(item.path),
  }))

  // The locale homes share the neutral `/` (which negotiates the locale) as
  // x-default, like the page head (Default.astro).
  const xDefaultPath =
    entry.groupKey === HOME_GROUP
      ? '/'
      : localizedEntries.find((item) => item.locale === defaultLocale)?.path ||
        localizedEntries[0]?.path

  if (xDefaultPath) {
    links.push({
      hreflang: 'x-default',
      href: absoluteUrl(xDefaultPath),
    })
  }

  return links
}

export function groupEntries(entries: readonly SitemapEntry[]) {
  const groups = new Map<string, SitemapEntry[]>()
  for (const entry of entries) {
    const group = groups.get(entry.groupKey) || []
    group.push(entry)
    groups.set(entry.groupKey, group)
  }
  return groups
}

// `/` itself is a noindex redirect stub and not in the sitemap; the locale
// homes are ordinary pages there (0.5).
function getUrlMeta(entry: SitemapEntry) {
  if (entry.isArticle && !entry.isFind) return { changefreq: 'monthly', priority: '0.7' }
  return { changefreq: 'monthly', priority: '0.5' }
}

export function buildSitemapXml(entries: SitemapEntry[]) {
  const groups = groupEntries(entries)

  const urls = entries
    .map((entry) => {
      const alternateXml = alternateLinks(entry, groups)
        .map(
          (link) =>
            `    <xhtml:link rel="alternate" hreflang="${escapeXml(link.hreflang)}" href="${escapeXml(link.href)}" />`,
        )
        .join('\n')
      const meta = getUrlMeta(entry)

      return [
        '  <url>',
        `    <loc>${escapeXml(absoluteUrl(entry.path))}</loc>`,
        entry.lastmod ? `    <lastmod>${escapeXml(entry.lastmod)}</lastmod>` : '',
        `    <changefreq>${meta.changefreq}</changefreq>`,
        `    <priority>${meta.priority}</priority>`,
        alternateXml,
        '  </url>',
      ]
        .filter((line) => line.trim().length > 0)
        .join('\n')
    })
    .join('\n')

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    urls,
    '</urlset>',
    '',
  ].join('\n')
}
