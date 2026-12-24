/**
 * Sitemap + robots.txt, both from the content model's routes
 * (src/content-model/site.ts), so neither can miss a page the build emits:
 * - the sitemap lists indexable physical pages; hreflang names real
 *   translations, never alias URLs;
 * - named search, answer and preview bots have full access. Other bots get
 *   the root and every copy of an open text. Training bots also get locale
 *   homes, projects and finds lists. A trailing $ makes each exception exact,
 *   so an allowed section cannot expose an article with a similar slug.
 */
import type { ContentRecord } from '../src/content-model/record.ts'
import type { ListedRecord } from '../src/content-model/site.ts'
import type { SupportedLocale } from '../src/locales/config.ts'
import type { SitemapEntry } from './lib/sitemap.ts'
import { readFileSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { loadRecords } from '../src/content-model/from-fs.ts'
import { buildSite } from '../src/content-model/site.ts'
import { finds as externalFinds } from '../src/data/finds.ts'
import { supportedLocales } from '../src/locales/config.ts'
import { absoluteUrl, buildSitemapXml, routeEntry, sectionEntry } from './lib/sitemap.ts'

function toIsoDate(value: unknown): string | undefined {
  if (!value) return undefined
  if (typeof value !== 'string' && !(value instanceof Date)) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

const STATIC_SECTIONS = ['', '/articles', '/notes', '/now', '/photos', '/projects', '/finds']
/** The site's guide for language models: written for exactly the restricted bots. */
const LLMS_TXT = ['/llms.txt']
/**
 * The joined text of compound articles (src/pages/parts). A crawler that
 * renders pages would otherwise see every part's text on every part's page.
 */
const PARTS_PREFIX = '/parts/'
/** Section pages with no text of the author's own: open to training crawlers. */
const TRAINING_ALLOWED_SECTIONS = ['', '/projects', '/finds']

/** Everything a list shows: a compound article changes when a part of it does. */
const withParts = (list: ListedRecord[]) =>
  list.flatMap((record) => [record, ...(record.parts ?? [])])

const recordDate = (record: ContentRecord) =>
  toIsoDate(record.data.updated) || toIsoDate(record.data.date)

function newest(dates: (string | undefined)[]) {
  return dates
    .filter((date): date is string => !!date)
    .sort()
    .at(-1)
}

/** `/now` is a log of `<NowEntry date="…">` blocks; the page changed when the newest was added. */
function nowLastmod(locale: SupportedLocale) {
  const body = readFileSync(resolve(`src/content/pages/${locale}/now.md`), 'utf8')
  return newest(
    [...body.matchAll(/<NowEntry\s(?:[^>]*\s)?date="([^"]+)"/g)].map((m) => toIsoDate(m[1])),
  )
}

async function collectEntries() {
  const entries: SitemapEntry[] = []
  const site = buildSite(await loadRecords())
  const routes = site.allRoutes()

  // A list page changed when the newest thing it lists did; the home,
  // photos and projects pages carry no editorial date, so they get none.
  const sectionLastmod: Record<string, (locale: SupportedLocale) => string | undefined> = {
    '/articles': (locale) => newest(withParts(site.listFor(locale, 'blog')).map(recordDate)),
    '/notes': (locale) => newest(withParts(site.listFor(locale, 'note')).map(recordDate)),
    '/finds': (locale) =>
      newest([
        ...site.listFor(locale, 'find').map(recordDate),
        ...externalFinds.map((find) => toIsoDate(find.date)),
      ]),
    '/now': nowLastmod,
  }

  for (const locale of supportedLocales) {
    for (const section of STATIC_SECTIONS) {
      entries.push(sectionEntry(locale, section, sectionLastmod[section]?.(locale)))
    }
  }

  for (const route of routes) {
    if (!route.indexable) continue
    entries.push(routeEntry(route, recordDate(route.record)))
  }

  const openPaths = routes.filter((route) => route.openToTraining).map((route) => route.path)
  return {
    entries: entries.sort((a, b) => a.path.localeCompare(b.path)),
    openPaths: [...new Set(openPaths)].sort(),
  }
}

function buildRobotsTxt(openPaths: string[]) {
  const sectionPaths = supportedLocales.flatMap((locale) =>
    TRAINING_ALLOWED_SECTIONS.map((section) => `/${locale}${section}`),
  )
  // Exact paths only: a prefix would also open everything that starts with it.
  const allow = (paths: string[]) => paths.map((path) => `Allow: ${path}$`)

  // Training & scraping crawlers: denied by default
  const trainingBots = [
    'GPTBot',
    'Google-Extended',
    'ClaudeBot',
    'Applebot-Extended',
    'CCBot',
    'meta-externalagent',
    'Amazonbot',
    'Bytespider',
    'FacebookBot',
  ]

  // Search & answer-engine crawlers — full access
  const searchBots = ['Googlebot', 'Bingbot', 'YandexBot', 'DuckDuckBot', 'Slurp', 'Applebot']
  const answerBots = [
    'OAI-SearchBot',
    'ChatGPT-User',
    'Claude-SearchBot',
    'Claude-User',
    'PerplexityBot',
    'Perplexity-User',
    'Amzn-SearchBot',
    'Amzn-User',
    'DuckAssistBot',
    'MistralAI-User',
    'Meta-WebIndexer',
    'meta-externalfetcher',
  ]

  // Social & messaging preview bots — full access
  const socialBots = [
    'facebookexternalhit',
    'Twitterbot',
    'LinkedInBot',
    'TelegramBot',
    'WhatsApp',
    'SkypeUriPreview',
  ]

  function trainingGroup(userAgent: string) {
    return [
      `User-agent: ${userAgent}`,
      'Allow: /$',
      ...allow(LLMS_TXT),
      ...allow(sectionPaths),
      ...allow(openPaths),
      'Disallow: /',
    ].join('\n')
  }

  function allowGroup(userAgent: string) {
    return [`User-agent: ${userAgent}`, 'Allow: /', `Disallow: ${PARTS_PREFIX}`].join('\n')
  }

  return [
    ...trainingBots.map(trainingGroup),
    ...searchBots.map(allowGroup),
    ...answerBots.map(allowGroup),
    ...socialBots.map(allowGroup),
    // Unknown crawlers: denied by default, except the root and the open texts.
    ['User-agent: *', 'Allow: /$', ...allow(LLMS_TXT), ...allow(openPaths), 'Disallow: /'].join(
      '\n',
    ),
    `Sitemap: ${absoluteUrl('/sitemap.xml')}`,
    "# I'm fond of robots; after all, I too am one.",
    '',
  ].join('\n\n')
}

async function run() {
  const outDir = resolve('dist')
  const { entries, openPaths } = await collectEntries()

  if (!entries.some((entry) => entry.isArticle)) {
    console.error(
      '[SEO] No indexable articles found — refusing to write the sitemap. Is src/content/articles populated?',
    )
    process.exit(1)
  }

  await mkdir(outDir, { recursive: true })
  await writeFile(resolve(outDir, 'sitemap.xml'), buildSitemapXml(entries), 'utf-8')
  await writeFile(resolve(outDir, 'robots.txt'), buildRobotsTxt(openPaths), 'utf-8')
  console.log(`[SEO] sitemap.xml (${entries.length} urls) + robots.txt → dist/`)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
