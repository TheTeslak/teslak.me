/**
 * Writes `dist/pagefind/`, the site search index, from the built article and
 * find pages. Runs after `astro build`.
 *
 * The content model decides what is searchable, never the pages' `robots`:
 * a fallback alias is `noindex` for search engines, yet it is the page a
 * reader of that locale must find.
 */
import type { ContentRoute } from '../src/content-model/site.ts'
import { readFile, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import * as pagefind from 'pagefind'
import { loadSite } from '../src/content-model/from-fs.ts'
import { escapeHtml } from '../src/search/engine.ts'

const outDir = resolve('dist')
const outputPath = resolve(outDir, 'pagefind')

/** Inside `<article>`, but controls, drawings or other pages' titles, not its text. */
const NOT_ARTICLE_TEXT = [
  '.ascii-wrapper',
  '.table-of-contents',
  '.header-anchor',
  '.article-links',
  '.translation-stats',
  '.source-backrefs',
  '.text-copy-button',
  '.popover-trigger-close-slot',
  '.photo-error',
  '.sr-only',
]

function kindOf({ record }: ContentRoute) {
  if (record.collection === 'finds') return 'find'
  return record.data.type.split('+').includes('note') ? 'note' : 'blog'
}

function articleOf(html: string, path: string) {
  const start = html.indexOf('<article')
  const end = html.lastIndexOf('</article>')
  if (start < 0 || end < start) throw new Error(`[Search] ${path}: no <article> in the built page`)
  return html.slice(start, end + '</article>'.length)
}

/**
 * Pagefind searches every metadata field, so only prose goes there. What the
 * result card merely shows is a filter: as metadata, the query "note" would
 * match every note. The empty `image` keeps Pagefind from adding the first
 * picture's path and alt text to the searchable fields. `lang` picks the index, so it is the locale the page is
 * served in, not the language of the text.
 */
async function toDocument(route: ContentRoute) {
  const { record, locale, path } = route
  const article = articleOf(await readFile(resolve(outDir, `${path.slice(1)}.html`), 'utf8'), path)
  const tags = (attribute: string, values: Record<string, string | number | undefined>) =>
    Object.entries(values)
      .filter(([, value]) => value)
      .map(
        ([key, value]) =>
          `<meta data-pagefind-${attribute}="${key}[content]" content="${escapeHtml(String(value))}">`,
      )
      .join('')
  const meta = tags('meta', {
    title: record.title,
    description: record.data.description || record.excerpt,
    tags: record.tags?.join(' '),
  })
  const filters = tags('filter', {
    tier: route.isFallback ? 'served' : 'own',
    kind: kindOf(route),
    lang: record.locale,
    date: record.data.date?.toISOString(),
    duration: record.duration,
  })
  return `<!doctype html><html lang="${locale}"><head><meta data-pagefind-meta="image[content]" content="">${meta}${filters}</head><body>${article}</body></html>`
}

function check(errors: string[]) {
  if (errors.length) throw new Error(`[Search] ${errors.join('\n')}`)
}

async function buildSearchIndex() {
  const site = await loadSite()
  const routes = site.allRoutes().filter((route) => route.record.visible)
  if (!routes.length)
    throw new Error('[Search] No visible pages: refusing to write an empty index.')

  const { index, errors } = await pagefind.createIndex({ excludeSelectors: NOT_ARTICLE_TEXT })
  check(errors)
  for (const route of routes) {
    const added = await index!.addHTMLFile({ url: route.path, content: await toDocument(route) })
    check(added.errors)
  }
  await rm(outputPath, { recursive: true, force: true })
  check((await index!.writeFiles({ outputPath })).errors)
  console.log(`[Search] ${routes.length} pages → dist/pagefind/`)
}

try {
  await buildSearchIndex()
} catch (error) {
  console.error(error)
  process.exitCode = 1
} finally {
  await pagefind.close()
}
