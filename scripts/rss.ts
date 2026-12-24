/**
 * Full-content RSS / Atom / JSON Feed generation: real rendered HTML (not
 * stripped text), absolute URLs, audio enclosures/attachments, per-locale feed
 * metadata, JSON Feed 1.1.
 */
import type { FeedOptions, Item } from 'feed'
import type { ContentRecord } from '../src/content-model/record.ts'
import type { SupportedLocale } from '../src/locales/config.ts'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { createMarkdownProcessor } from '@astrojs/markdown-remark'
import { Feed } from 'feed'
import { loadSite } from '../src/content-model/from-fs.ts'
import { externalFindsLang, finds } from '../src/data/finds.ts'
import {
  getFeedName,
  getLanguageTag,
  localeConfig,
  supportedLocales,
} from '../src/locales/config.ts'
import { resolveArticleAudio } from '../src/utils/article-audio.ts'
import { getFindPath } from '../src/utils/find-path.ts'
import {
  createFeedRehypePlugins,
  markdownProcessorOptions,
  remarkPlugins,
} from '../src/utils/markdown-pipeline.ts'
import { siteOrigin } from '../src/utils/site.ts'

const AUTHOR = {
  name: 'Teslak',
  email: 'hi@teslak.me',
  link: siteOrigin,
}

// Loaded once: the feed items and the components that list other articles
// (`<ArticleLinks>`, `<TranslationStats>`) read the same records.
const site = await loadSite()

const markdown = await createMarkdownProcessor({
  ...markdownProcessorOptions,
  remarkPlugins: [...remarkPlugins],
  rehypePlugins: createFeedRehypePlugins(() => site),
})

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => {
    switch (c) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      case "'":
        return '&#39;'
      default:
        return c
    }
  })
}

// ---------------------------------------------------------------------------
// Feed HTML normalization
// ---------------------------------------------------------------------------

function normalizeFeedUrl(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return undefined
  return value.startsWith('/') ? siteOrigin + value : value
}

function normalizeFeedHtml(html: string) {
  return html
    .replace(/\b(src|href|poster)=(["'])\/(?!\/)/g, `$1=$2${siteOrigin}/`)
    .replace(/\bsrcset=(["'])(.*?)\1/g, (_match, quote: string, srcset: string) => {
      const normalized = srcset
        .split(',')
        .map((candidate) => {
          const trimmed = candidate.trim()
          if (!trimmed.startsWith('/')) return trimmed
          return `${siteOrigin}${trimmed}`
        })
        .join(', ')
      return `srcset=${quote}${normalized}${quote}`
    })
}

async function getFeedContent(article: ContentRecord, locale: SupportedLocale, link: string) {
  const rendered = await markdown.render(article.body, {
    fileURL: pathToFileURL(resolve(article.file)),
    frontmatter: article.data,
  })
  const html = normalizeFeedHtml(rendered.code)
  const note = escapeHtml(localeConfig[locale].feedReaderNote)
  const href = escapeHtml(link)
  return `${html.trim()}\n\n<p><a href="${href}">${note}</a></p>\n`
}

// ---------------------------------------------------------------------------
// Attachments
// ---------------------------------------------------------------------------

/**
 * Resolves `audio: true` (and the cached duration) with the same resolver the
 * page uses (src/utils/article-audio.ts). The page reports problems, so the
 * feed stays quiet about them.
 */
function normalizeFeedAudio(article: ContentRecord): Item['audio'] | undefined {
  const audio = resolveArticleAudio(article.data.audio, article.locale, article.slug, () => {})
  const url = normalizeFeedUrl(audio?.url)
  if (!audio || !url) return undefined
  return {
    url,
    ...(audio.title ? { title: audio.title } : {}),
    ...(audio.durationSeconds ? { duration: audio.durationSeconds } : {}),
  }
}

function getMimeType(url: string, fallbackType: string) {
  const ext = url.split('.').pop()?.toLowerCase()
  const mimeTypes: Record<string, string> = {
    avif: 'image/avif',
    gif: 'image/gif',
    jpeg: 'image/jpeg',
    jpg: 'image/jpeg',
    m4a: 'audio/mp4',
    mp3: 'audio/mpeg',
    ogg: 'audio/ogg',
    opus: 'audio/ogg',
    png: 'image/png',
    svg: 'image/svg+xml',
    wav: 'audio/wav',
    webp: 'image/webp',
  }
  return ext && mimeTypes[ext] ? mimeTypes[ext] : `${fallbackType}/${ext || 'octet-stream'}`
}

/**
 * `title`, `size_in_bytes` and `duration_in_seconds` when known. JSON Feed 1.1
 * wants a number for the duration, so it is given in seconds, not as `m:ss`.
 */
function getAudioAttachment(audio: Item['audio']) {
  if (!audio) return undefined
  const value = typeof audio === 'string' ? { url: audio } : audio
  if (!value.url) return undefined
  return {
    url: value.url,
    mime_type: value.type || getMimeType(value.url, 'audio'),
    ...(value.title ? { title: value.title } : {}),
    ...(value.length ? { size_in_bytes: value.length } : {}),
    ...(value.duration ? { duration_in_seconds: value.duration } : {}),
  }
}

function getFeedCategories(tags: unknown) {
  if (!Array.isArray(tags)) return undefined
  const categories = tags
    .filter((tag): tag is string => typeof tag === 'string')
    .map((tag) => tag.trim().replace(/^#+/, ''))
    .filter(Boolean)
    .map((name) => ({ name }))
  return categories.length ? categories : undefined
}

function toFeedDate(value: unknown, filePath: string, field: string): Date {
  const date = value instanceof Date ? value : new Date(value as string | number)
  if (Number.isNaN(date.getTime()))
    throw new TypeError(`[RSS] Invalid "${field}" in ${filePath}: ${String(value)}`)
  return date
}

/**
 * A feed item and the language its title and text are written in, which for a
 * find can differ from the feed's: finds are English in every locale's feed.
 */
interface FeedItem extends Item {
  lang: SupportedLocale
}

/**
 * The feed's language on `<feed>`, and on an `<entry>` whose text is in another
 * one. `feed` writes entries in item order with a bare `<entry>` tag, and bodies
 * are CDATA of escaped HTML, so the n-th tag is the n-th item; a count mismatch
 * fails the build rather than label the wrong entry.
 */
function withAtomLanguage(xml: string, locale: SupportedLocale, items: readonly FeedItem[]) {
  const parts = xml.split('<entry>')
  if (parts.length !== items.length + 1)
    throw new Error(`[RSS] ${parts.length - 1} Atom entries for ${items.length} items`)
  const entries = parts
    .slice(1)
    .map((part, index) =>
      items[index].lang === locale
        ? `<entry>${part}`
        : `<entry xml:lang="${getLanguageTag(items[index].lang)}">${part}`,
    )
  return [parts[0], ...entries]
    .join('')
    .replace(
      '<feed xmlns="http://www.w3.org/2005/Atom">',
      `<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${getLanguageTag(locale)}">`,
    )
}

// ---------------------------------------------------------------------------

async function buildLocaleFeed(locale: SupportedLocale, articles: readonly ContentRecord[]) {
  const feedName = getFeedName(locale)
  const feedUrl = `${siteOrigin}/${feedName}`

  const options: FeedOptions = {
    title: localeConfig[locale].feedTitle,
    description: localeConfig[locale].feedDescription,
    id: `${siteOrigin}/${locale}/`,
    link: `${siteOrigin}/${locale}/`,
    language: getLanguageTag(locale),
    copyright: 'CC BY-NC-SA 4.0 2026 © Teslak',
    feedLinks: {
      json: `${feedUrl}.json`,
      atom: `${feedUrl}.atom`,
      rss: `${feedUrl}.xml`,
    },
  }

  const posts: FeedItem[] = []
  for (const article of articles) {
    if (article.collection !== 'articles') continue
    if (article.locale !== locale) continue
    // Skip posts that should not be indexed or distributed.
    if (!article.indexable) continue
    if ((article.data.lang || locale) !== locale) continue

    const link = `${siteOrigin}${article.path}`
    const publishedAt = toFeedDate(article.data.date, article.file, 'date')
    const updatedAt = article.data.updated
      ? toFeedDate(article.data.updated, article.file, 'updated')
      : publishedAt

    const item: FeedItem = {
      lang: article.data.lang,
      id: link,
      title: article.data.title || article.slug,
      description: article.data.description || article.excerpt || undefined,
      category: getFeedCategories(article.tags),
      // feed uses `date` as Atom <updated> / JSON Feed date_modified and
      // `published` as Atom <published> / RSS <pubDate>.
      date: updatedAt,
      published: publishedAt,
      content: await getFeedContent(article, locale, link),
      author: [AUTHOR],
      link,
    }

    item.image = normalizeFeedUrl(article.image) || `${siteOrigin}/og.jpg`

    const audio = normalizeFeedAudio(article)
    if (audio) item.audio = audio

    posts.push(item)
  }

  const findItems = getFindFeedItems(locale, articles)
  const items = [...posts, ...findItems]
  items.sort((a, b) => +new Date(b.date) - +new Date(a.date))
  if (items.length) options.updated = items[0].date

  return { feedName, options, items, postCount: posts.length, findCount: findItems.length }
}

/**
 * Finds in the feed: both the external links from
 * `src/data/finds.ts` and the internal find pages. Neither carries the article
 * body — an external find has none, and an internal one reads better on the
 * site — so each gets a short description plus a link, and the `find` category
 * lets a reader filter them out.
 *
 * Ids are namespaced `urn:teslak:find:<id>` and checked for collisions across
 * both kinds, because a link and a page could be given the same slug.
 */
function getFindFeedItems(locale: SupportedLocale, articles: readonly ContentRecord[]): FeedItem[] {
  const ids = new Set<string>()
  const items: FeedItem[] = []

  for (const find of finds) {
    if (!find.date) continue
    if (ids.has(find.id)) throw new Error(`[RSS] duplicate find id: ${find.id}`)
    ids.add(find.id)

    const url = new URL(find.url)
    if (!['http:', 'https:'].includes(url.protocol))
      throw new Error(`[RSS] unsupported find URL protocol for ${find.id}: ${url.protocol}`)

    const date = toFeedDate(find.date, `find:${find.id}`, 'date')
    const domain = url.hostname.replace(/^www\./, '')
    const description = find.desc?.trim()

    items.push({
      lang: externalFindsLang,
      id: `urn:teslak:find:${find.id}`,
      title: find.title,
      description,
      content: [
        description ? `<p>${escapeHtml(description)}</p>` : '',
        `<p><a href="${escapeHtml(url.href)}">${escapeHtml(domain)}</a></p>`,
      ]
        .filter(Boolean)
        .join('\n'),
      date,
      published: date,
      author: [AUTHOR],
      category: [{ name: 'find' }],
      link: url.href,
    })
  }

  for (const page of articles) {
    if (page.collection !== 'finds') continue
    // One entry per find, not one per locale alias: the text is the same file.
    if (page.locale !== (page.data.lang || page.locale)) continue
    if (!page.indexable) continue
    if (ids.has(page.slug)) throw new Error(`[RSS] duplicate find id: ${page.slug}`)
    ids.add(page.slug)

    const link = `${siteOrigin}${getFindPath(locale, page.slug)}`
    const published = toFeedDate(page.data.date, page.file, 'date')
    const updated = page.data.updated
      ? toFeedDate(page.data.updated, page.file, 'updated')
      : published
    const description = page.data.description || page.excerpt || undefined

    items.push({
      // The find's own language; the link still opens the reader's locale.
      lang: page.data.lang,
      id: `urn:teslak:find:${page.slug}`,
      title: page.data.title || page.slug,
      description,
      content: [
        description ? `<p>${escapeHtml(description)}</p>` : '',
        `<p><a href="${escapeHtml(link)}">${escapeHtml(localeConfig[locale].feedReaderNote)}</a></p>`,
      ]
        .filter(Boolean)
        .join('\n'),
      date: updated,
      published,
      author: [AUTHOR],
      category: [{ name: 'find' }, { name: page.data.ai === true ? 'synthetic' : 'synthesis' }],
      link,
    })
  }

  return items
}

function toJsonFeedAuthor(author = AUTHOR) {
  return { name: author.name, url: author.link }
}

/** The JSON Feed fields this script sets; the rest of `feed.json1()` passes through. */
interface JsonFeed {
  [field: string]: unknown
  items?: Record<string, unknown>[]
}

function toJsonFeed(feed: Feed, options: FeedOptions, items: FeedItem[], locale: SupportedLocale) {
  const jsonFeed = JSON.parse(feed.json1()) as JsonFeed
  const author = toJsonFeedAuthor()

  jsonFeed.version = 'https://jsonfeed.org/version/1.1'
  jsonFeed.language = getLanguageTag(locale)
  jsonFeed.favicon = options.favicon
  jsonFeed.authors = [author]
  // Keep the deprecated JSON Feed 1.0 field for older readers.
  jsonFeed.author = author

  jsonFeed.items = (jsonFeed.items ?? []).map((jsonItem, index) => {
    const item = items[index]
    const attachment = getAudioAttachment(item.audio)
    const tags = item.category
      ?.map((category) => category.name)
      .filter((name): name is string => !!name)

    return {
      ...jsonItem,
      id: item.id || item.link,
      language: getLanguageTag(item.lang),
      authors: [author],
      ...(tags?.length ? { tags } : {}),
      ...(attachment ? { attachments: [attachment] } : {}),
    }
  })

  return JSON.stringify(jsonFeed, null, 4)
}

async function writeFeed(
  name: string,
  options: FeedOptions,
  items: FeedItem[],
  locale: SupportedLocale,
) {
  options.author = AUTHOR
  options.image = `${siteOrigin}/avatar.avif`
  options.favicon = `${siteOrigin}/logo.png`

  const feed = new Feed(options)
  items.forEach((item) => feed.addItem(item))

  await mkdir(dirname(`./dist/${name}`), { recursive: true })
  await writeFile(`./dist/${name}.xml`, feed.rss2(), 'utf-8')
  await writeFile(`./dist/${name}.atom`, withAtomLanguage(feed.atom1(), locale, items), 'utf-8')
  await writeFile(`./dist/${name}.json`, toJsonFeed(feed, options, items, locale), 'utf-8')
}

async function run() {
  const articles = site.records
  if (articles.length === 0) {
    console.error(
      '[RSS] No articles found — refusing to write empty feeds. Is src/content/articles populated?',
    )
    process.exit(1)
  }

  for (const locale of supportedLocales) {
    const { feedName, options, items, postCount, findCount } = await buildLocaleFeed(
      locale,
      articles,
    )
    await writeFeed(feedName, options, items, locale)
    console.log(
      `[RSS] ${locale.toUpperCase()}: ${postCount} posts + ${findCount} finds → dist/${feedName}.xml`,
    )
  }
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
