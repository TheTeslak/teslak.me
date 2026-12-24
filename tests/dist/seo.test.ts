/**
 * SEO contract over the built site.
 *
 * The expected set of fallback aliases is re-derived here from the content
 * files, independently of src/utils/article-locales.ts and the posts model: a
 * gate that imports the production model can only agree with it. Only the
 * visibility policy is shared — tests/unit/post-visibility.test.ts pins it.
 */
import type { Root } from 'hast'
import assert from 'node:assert/strict'
import { globSync, readFileSync, statSync } from 'node:fs'
import { describe, test } from 'node:test'
import sharp from 'sharp'
import {
  getLanguageTag,
  isSupportedLanguageTag,
  isSupportedLocale,
  supportedLocales,
} from '../../src/locales/config.ts'
import { parseFrontmatter } from '../../src/utils/frontmatter.ts'
import { isPostEligible, isPostIndexable, isPostRoutable } from '../../src/utils/post-visibility.ts'
import { parseRobots } from '../support/robots.ts'
import {
  attr,
  distPath,
  exists,
  files,
  htmlPages,
  meta,
  page,
  read,
  select,
  selectAll,
  toString,
  violations,
} from './load.ts'

const siteOrigin = 'https://teslak.me'
const OG_WIDTH = 1200
const OG_HEIGHT = 630
const OG_MAX_BYTES = 5 * 1024 * 1024

const REQUIRED_META = [
  'og:site_name',
  'og:title',
  'og:description',
  'og:url',
  'og:type',
  'og:image',
  'og:image:type',
  'og:image:width',
  'og:image:height',
  'og:image:alt',
  'og:locale',
  'twitter:card',
  'twitter:title',
  'twitter:description',
  'twitter:image',
  'twitter:image:alt',
]

const isNotFound = (name: string) => name === '404.html' || /^[a-z]{2}\/404\.html$/.test(name)
/** Pages held to the full contract: not the neutral redirect stub, not the 404s. */
const contentPages = htmlPages.filter((name) => name !== 'index.html' && !isNotFound(name))

/** Every article and find file with its built page, read from the Markdown alone. */
const sourcePages = globSync('src/content/{articles,finds}/*/*.md')
  .sort()
  .map((file) => {
    const [, collection, locale, slug] = /content\/(\w+)\/(\w+)\/([^/]+)\.md$/.exec(file)!
    const name = collection === 'finds' ? `${locale}/finds/${slug}.html` : `${locale}/${slug}.html`
    return { name, collection, slug, data: parseFrontmatter(readFileSync(file, 'utf8')).data }
  })
  .filter(({ name }) => htmlPages.includes(name))

/** The sitemap's `<url>` entries: location and `hreflang` alternates. */
function sitemapUrls() {
  return [...read('sitemap.xml').matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => ({
    loc: /<loc>([^<]+)<\/loc>/.exec(m[1])![1],
    alternates: [
      ...m[1].matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g),
    ].map((link) => ({ hreflang: link[1], href: link[2] })),
  }))
}

const canonicalOf = (tree: Root) => attr(select('link[rel="canonical"]', tree), 'href')
const hreflangsOf = (tree: Root) =>
  selectAll('link[rel="alternate"][hreflang]', tree).map((node) => ({
    hreflang: attr(node, 'hreflang') ?? '',
    href: attr(node, 'href'),
  }))
const isNoindex = (robots: string | undefined) =>
  !!robots?.split(',').some((value) => value.trim() === 'noindex')

/** `https://teslak.me/en/x` → `en/x.html`; `/` → `index.html` (`build.format: 'file'`). */
function htmlPageForUrl(href: string) {
  const pathname = new URL(href, siteOrigin).pathname.replace(/\/+$/, '')
  return pathname ? `${pathname.slice(1)}.html` : 'index.html'
}

/** `ru/x.html` canonicalising to `/en/x` (or `/en/finds/x`): same page, other locale. */
function isCrossLocaleAlias(name: string, canonical: string | undefined) {
  if (!canonical) return false
  const pageMatch = name.match(/^([^/]+)\/((?:finds\/)?[^/]+)\.html$/)
  const canonicalMatch = new URL(canonical, siteOrigin).pathname.match(
    /^\/([^/]+)\/((?:finds\/)?[^/]+)$/,
  )
  if (!pageMatch || !canonicalMatch) return false
  return (
    isSupportedLocale(pageMatch[1]) &&
    isSupportedLocale(canonicalMatch[1]) &&
    pageMatch[1] !== canonicalMatch[1] &&
    pageMatch[2] === canonicalMatch[2]
  )
}

function expectedFallbackSource(target: string, routable: Set<string>) {
  if (routable.has(target)) return target
  if (routable.has('en')) return 'en'
  if (routable.size === 1) return [...routable][0]
  if (routable.size > 1)
    throw new Error(`Ambiguous fallback for "${target}": ${[...routable].join(', ')}.`)
}

/**
 * Fallback aliases the content implies, derived from the Markdown files alone:
 * alias page → the source page it shows.
 */
const expectedFallbackPages = (() => {
  const pages = new Map<string, string>()
  for (const { glob, prefix } of [
    { glob: 'src/content/articles/*/*.md', prefix: '' },
    { glob: 'src/content/finds/*/*.md', prefix: 'finds/' },
  ]) {
    const entries = new Map<string, { physical: Set<string>; routable: Set<string> }>()
    for (const file of globSync(glob).sort()) {
      const match = file.match(/\/([^/]+)\/([^/]+)\.md$/)
      if (!match || !isSupportedLocale(match[1])) continue
      const [, locale, slug] = match
      const state = entries.get(slug) ?? { physical: new Set(), routable: new Set() }
      state.physical.add(locale)
      if (isPostRoutable(parseFrontmatter(readFileSync(file, 'utf8')).data))
        state.routable.add(locale)
      entries.set(slug, state)
    }
    for (const [slug, state] of entries)
      for (const target of supportedLocales) {
        if (state.physical.has(target)) continue
        const source = expectedFallbackSource(target, state.routable)
        if (source) pages.set(`${target}/${prefix}${slug}.html`, `${source}/${prefix}${slug}.html`)
      }
  }
  return pages
})()

describe('seo: every page', () => {
  test('has title, html lang, description, canonical, x-default and the social card', () => {
    const v = violations()
    for (const name of contentPages) {
      const tree = page(name)
      v.check(toString(select('title', tree) ?? tree).trim(), `${name}: missing <title>`)
      v.check(attr(select('html', tree) ?? undefined, 'lang'), `${name}: missing <html lang>`)
      v.check(meta(tree, 'description'), `${name}: missing meta description`)
      v.check(canonicalOf(tree), `${name}: missing canonical`)
      v.check(
        hreflangsOf(tree).some((link) => link.hreflang === 'x-default'),
        `${name}: missing x-default hreflang`,
      )
      for (const key of REQUIRED_META) v.check(meta(tree, key), `${name}: missing ${key}`)
      v.check(meta(tree, 'og:url') === canonicalOf(tree), `${name}: og:url ≠ canonical`)
    }
    v.assertNone()
  })

  test('hreflang links are supported tags on this origin and point at built pages', () => {
    const v = violations()
    const built = new Set(htmlPages)
    for (const name of contentPages) {
      for (const { hreflang, href } of hreflangsOf(page(name))) {
        if (hreflang !== 'x-default')
          v.check(isSupportedLanguageTag(hreflang), `${name}: unsupported hreflang "${hreflang}"`)
        if (!href) v.add(`${name}: hreflang "${hreflang}" has no href`)
        else if (new URL(href, siteOrigin).origin !== siteOrigin)
          v.add(`${name}: hreflang "${hreflang}" leaves ${siteOrigin}`)
        else v.check(built.has(htmlPageForUrl(href)), `${name}: hreflang "${hreflang}" → ${href}`)
      }
    }
    v.assertNone()
  })

  test('JSON-LD blocks parse and declare schema.org', () => {
    const v = violations()
    let blocks = 0
    for (const name of contentPages) {
      for (const node of selectAll('script[type="application/ld+json"]', page(name))) {
        blocks += 1
        try {
          const data = JSON.parse(toString(node))
          for (const item of Array.isArray(data) ? data : [data])
            v.check(item['@context'] === 'https://schema.org', `${name}: JSON-LD @context`)
        } catch {
          v.add(`${name}: JSON-LD is not valid JSON`)
        }
      }
    }
    v.check(blocks > 0, 'no page carries JSON-LD')
    v.assertNone()
  })

  // Drafts, clips, hidden and undated pages keep `noindex, nofollow`
  // regardless of any extra directives in the frontmatter.
  test('every article and find page carries the robots of its visibility row', () => {
    const v = violations()
    const directives = (robots: string | undefined) =>
      (robots ?? '').split(',').map((value) => value.trim().toLowerCase())
    for (const { name, data } of sourcePages) {
      const robots = meta(page(name), 'robots')
      if (isPostIndexable(data)) v.check(!isNoindex(robots), `${name}: indexable, yet ${robots}`)
      else if (!isPostEligible(data))
        v.check(
          directives(robots).includes('noindex') && directives(robots).includes('nofollow'),
          `${name}: must be noindex, nofollow, is ${robots}`,
        )
      else
        v.check(
          robots === String(data.robots).trim(),
          `${name}: robots ${robots}, wrote ${data.robots}`,
        )
    }
    v.assertNone()
  })
})

describe('seo: Open Graph images', () => {
  test('every OG image is hosted here, deployed, PNG/JPEG, 1200×630, under 5 MB', async () => {
    const v = violations()
    const images = new Set<string>()
    for (const name of contentPages) {
      const url = new URL(meta(page(name), 'og:image')!, siteOrigin)
      v.check(url.origin === siteOrigin, `${name}: og:image is on ${url.origin}`)
      images.add(decodeURIComponent(url.pathname))
    }
    for (const path of images) {
      if (!exists(path)) {
        v.add(`${path}: not in dist/`)
        continue
      }
      const { format, width, height } = await sharp(distPath(path)).metadata()
      v.check(format === 'png' || format === 'jpeg', `${path}: format ${format}`)
      v.check(width === OG_WIDTH && height === OG_HEIGHT, `${path}: ${width}×${height}`)
      v.check(statSync(distPath(path)).size <= OG_MAX_BYTES, `${path}: over 5 MB`)
    }
    v.assertNone()
  })
})

describe('seo: fallback aliases', () => {
  test('exist exactly where the content implies, canonicalise to their source, are noindex', () => {
    const v = violations()
    v.check(expectedFallbackPages.size > 0, 'content implies no fallback alias at all')
    for (const name of contentPages) {
      const tree = page(name)
      const canonical = canonicalOf(tree)
      const isAlias = isCrossLocaleAlias(name, canonical)
      if (isAlias && !expectedFallbackPages.has(name)) v.add(`${name}: unexpected fallback alias`)
      if (!expectedFallbackPages.has(name)) continue
      v.check(isAlias, `${name}: does not canonicalise to its source`)
      v.check(
        canonical !== `${siteOrigin}/${name.replace(/\.html$/, '')}`,
        `${name}: canonical points at the alias itself`,
      )
      v.check(isNoindex(meta(tree, 'robots')), `${name}: must be noindex`)
    }
    for (const name of expectedFallbackPages.keys())
      v.check(contentPages.includes(name), `${name}: expected fallback alias was not built`)
    v.assertNone()
  })
})

describe('seo: special pages and files', () => {
  test('custom 404s exist, are noindex, without canonical or hreflang', () => {
    assert.ok(exists('404.html'), 'root 404.html is missing')
    const v = violations()
    for (const name of htmlPages.filter(isNotFound)) {
      const tree = page(name)
      v.check(isNoindex(meta(tree, 'robots')), `${name}: must be noindex`)
      v.check(!canonicalOf(tree), `${name}: must not declare a canonical`)
      v.check(!hreflangsOf(tree).length, `${name}: must not declare hreflang`)
    }
    v.assertNone()
  })

  test('root redirect stub: noindex, canonical /en, keeps ?query#hash', () => {
    const tree = page('index.html')
    assert.equal(meta(tree, 'robots'), 'noindex')
    assert.equal(canonicalOf(tree), `${siteOrigin}/en`)
    assert.match(read('index.html'), /\$\{window\.location\.search\}\$\{window\.location\.hash\}/)
  })

  // A fallback alias is noindex and canonicalises elsewhere, so it fails here too.
  test('sitemap lists only built, indexable pages, each by its canonical', () => {
    const v = violations()
    const urls = sitemapUrls()
    v.check(urls.length > 0, 'sitemap lists nothing')
    for (const { loc } of urls) {
      const name = htmlPageForUrl(loc)
      if (!htmlPages.includes(name)) {
        v.add(`${loc}: not built`)
        continue
      }
      v.check(!isNoindex(meta(page(name), 'robots')), `${loc}: listed but noindex`)
      const canonical = canonicalOf(page(name))
      v.check(canonical === loc, `${loc}: canonical is ${canonical}`)
    }
    v.assertNone()
  })

  // From the Markdown and the shared visibility policy alone: an indexable
  // text the sitemap forgot, or a closed one it lists, fails here even though
  // every URL it does list is fine.
  test('sitemap: lists exactly the indexable articles and finds', () => {
    const v = violations()
    const listed = new Set(sitemapUrls().map(({ loc }) => htmlPageForUrl(loc)))
    const indexable = sourcePages.filter(({ data }) => isPostIndexable(data))
    v.check(
      indexable.some(({ collection }) => collection === 'articles'),
      'no indexable article',
    )
    v.check(
      indexable.some(({ collection }) => collection === 'finds'),
      'no indexable find',
    )
    for (const { name } of indexable) v.check(listed.has(name), `${name}: missing from sitemap`)
    for (const { name, data } of sourcePages)
      if (!isPostIndexable(data)) v.check(!listed.has(name), `${name}: listed but not indexable`)
    v.assertNone()
  })

  // The URLs sharing a path after the locale are one page in several
  // languages; each lists exactly those as alternates, so an article named like
  // a section (`/en/home`) cannot join the locale homes' group.
  test('sitemap: alternates are exactly the listed translations of the same page', () => {
    const v = violations()
    const urls = sitemapUrls()
    const pageKey = (href: string) => new URL(href).pathname.replace(/^\/[^/]+/, '')
    const localeOf = (href: string) => new URL(href).pathname.split('/')[1]
    for (const { loc, alternates } of urls) {
      const expected = urls
        .filter((other) => pageKey(other.loc) === pageKey(loc))
        .map((other) => other.loc)
        .sort()
      const actual = alternates
        .filter(({ hreflang }) => hreflang !== 'x-default')
        .map(({ href }) => href)
        .sort()
      v.check(
        JSON.stringify(actual) === JSON.stringify(expected),
        `${loc}: alternates ${actual.join(', ')}; expected ${expected.join(', ')}`,
      )
      for (const { hreflang, href } of alternates) {
        if (hreflang === 'x-default') continue
        const locale = localeOf(href)
        v.check(
          isSupportedLocale(locale) && getLanguageTag(locale) === hreflang,
          `${loc}: hreflang ${hreflang} → ${href}`,
        )
      }
    }
    v.assertNone()
  })

  test('robots.txt points at the sitemap', () => {
    assert.match(read('robots.txt'), new RegExp(`^Sitemap: ${siteOrigin}/sitemap\\.xml$`, 'm'))
  })

  test('_redirects has no SPA catch-all (missing pages stay real 404s)', () => {
    if (!exists('_redirects')) return
    assert.doesNotMatch(read('_redirects'), /^\/\*\s+\/index\.html\s+200!?$/m)
  })
})

describe('seo: crawler policy', () => {
  const robots = parseRobots(read('robots.txt'))
  const pathOf = (name: string) => `/${name.replace(/\.html$/, '')}`
  const SEARCH_BOTS = ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot']
  const TRAINING_BOTS = ['GPTBot', 'Google-Extended', 'ClaudeBot', 'CCBot', 'Applebot-Extended']
  // `open: true` covers every served copy of the text: its own page and the
  // fallback aliases that show it (docs/development.md, "Crawler access").
  const openSources = new Set(
    sourcePages.filter(({ data }) => data.open === true).map(({ name }) => name),
  )
  const openPages = new Set(
    [
      ...openSources,
      ...[...expectedFallbackPages]
        .filter(([, source]) => openSources.has(source))
        .map(([alias]) => alias),
    ].map(pathOf),
  )
  const articlePages = contentPages.filter((name) => select('article.e-content', page(name)))
  const isOriginal = (name: string) => {
    const tree = page(name)
    return canonicalOf(tree) === `${siteOrigin}${pathOf(name)}` && !isNoindex(meta(tree, 'robots'))
  }

  test('search, answer and preview bots may fetch every page', () => {
    const v = violations()
    for (const bot of SEARCH_BOTS) {
      v.check(robots.agents.includes(bot.toLowerCase()), `${bot}: no group of its own`)
      for (const name of contentPages)
        v.check(robots.allows(bot, pathOf(name)), `${bot} is kept from ${pathOf(name)}`)
    }
    v.assertNone()
  })

  test('training bots: open articles allowed; other indexable articles, finds and sections not', () => {
    const v = violations()
    v.check(openPages.size > 0, 'no open article to allow')
    for (const bot of TRAINING_BOTS) {
      v.check(robots.agents.includes(bot.toLowerCase()), `${bot}: no group of its own`)
      for (const path of openPages) v.check(robots.allows(bot, path), `${bot} is kept from ${path}`)
      for (const name of articlePages.filter(isOriginal)) {
        const path = pathOf(name)
        if (!openPages.has(path)) v.check(!robots.allows(bot, path), `${bot} may fetch ${path}`)
      }
      // Rules are prefixes: an allowed path must not open what merely starts like it.
      for (const path of openPages)
        v.check(!robots.allows(bot, `${path}-2`), `${bot} may fetch ${path}-2`)
      for (const locale of supportedLocales)
        for (const section of ['articles', 'notes', 'photos', 'now'])
          v.check(
            !robots.allows(bot, `/${locale}/${section}`),
            `${bot} may fetch /${locale}/${section}`,
          )
      // Full texts outside the pages: the feeds and the search index.
      for (const file of [...files('feed*'), ...files('pagefind/**')])
        v.check(!robots.allows(bot, `/${file}`), `${bot} may fetch /${file}`)
    }
    v.assertNone()
  })

  test('training bots are kept from every served copy of a closed text: aliases and drafts too', () => {
    const v = violations()
    for (const bot of TRAINING_BOTS)
      for (const name of articlePages.filter((name) => !isOriginal(name))) {
        const canonical = canonicalOf(page(name)) ?? ''
        if (openPages.has(canonical.replace(siteOrigin, ''))) continue
        v.check(!robots.allows(bot, pathOf(name)), `${bot} may fetch ${pathOf(name)}`)
      }
    v.assertNone()
  })

  test('an unknown crawler gets the root and open articles only', () => {
    const v = violations()
    v.check(robots.allows('SomeNewBot', '/'), 'root is closed')
    for (const bot of [...TRAINING_BOTS, 'SomeNewBot'])
      v.check(robots.allows(bot, '/llms.txt'), `${bot} is kept from /llms.txt`)
    for (const path of openPages) v.check(robots.allows('SomeNewBot', path), `${path} is closed`)
    for (const name of contentPages) {
      const path = pathOf(name)
      if (!openPages.has(path)) v.check(!robots.allows('SomeNewBot', path), `${path} is open`)
    }
    v.assertNone()
  })
})
