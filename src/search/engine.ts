/**
 * Site search over the Pagefind index (scripts/search-index.ts): a query to
 * ranked hits, and a hit to escaped result-card HTML. The Pagefind API is
 * passed in, so ranking is testable without a browser; the DOM side is
 * src/scripts/search-sub-nav.ts.
 */
import { formatDate } from '../utils/dates.ts'

const MAX_RESULTS = 10
const MAX_SECTIONS = 3
const FIND_WEIGHT = 0.4

export const PAGEFIND_OPTIONS = {
  excerptLength: 20,
  ranking: { metaWeights: { title: 10, description: 5, tags: 3 } },
}

interface PagefindSection {
  title: string
  url: string
  /** Escaped by Pagefind; the only markup is `<mark>`. */
  excerpt: string
  locations: number[]
}

export interface PagefindPage {
  url: string
  raw_content: string
  excerpt: string
  meta: Record<string, string>
  filters: Record<string, string[]>
  /** Indexes of the matched words in `raw_content`. */
  locations: number[]
  sub_results: PagefindSection[]
}

interface PagefindResult {
  score: number
  matchedMetaFields?: string[]
  data: () => Promise<PagefindPage>
}

interface Filters {
  tier: string
  kind?: string
  not?: { kind: string }
}

export interface Pagefind {
  options: (options: typeof PAGEFIND_OPTIONS) => Promise<void>
  init: () => Promise<void>
  destroy: () => Promise<void>
  search: (query: string, options: { filters: Filters }) => Promise<{ results: PagefindResult[] }>
}

export interface SearchHit {
  page: PagefindPage
  /** The query's words and the forms of them the page has. */
  terms: string[]
}

export const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  )
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export const words = (value: string) => value.match(/[\p{L}\p{N}_]+/gu) || []
export const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/**
 * Matches are found in the raw text and each piece is escaped on its own, so a
 * query like `amp` never lands inside an `&amp;` the escaping produced.
 */
export function highlighted(value: string, terms: string[]) {
  if (!terms.length) return escapeHtml(value)
  const pattern = new RegExp(
    [...terms]
      .sort((a, b) => b.length - a.length)
      .map(escapeRegex)
      .join('|'),
    'gi',
  )
  let html = ''
  let last = 0
  for (const match of value.matchAll(pattern)) {
    if (!match[0]) continue
    html += `${escapeHtml(value.slice(last, match.index))}<mark>${escapeHtml(match[0])}</mark>`
    last = match.index + match[0].length
  }
  return html + escapeHtml(value.slice(last))
}

/**
 * Pagefind shortens a word it does not know until something matches: "captcha"
 * finds "C++", "amp" finds every "a". A word counts only when it shares the
 * opening third of the query's word, which still lets a late typo through.
 */
function resembles(word: string, term: string) {
  const opening = Math.max(2, Math.ceil(term.length / 3))
  return fold(word).includes(fold(term).slice(0, opening))
}

function toHit(page: PagefindPage, metaFields: string[], query: string): SearchHit | undefined {
  const content = page.raw_content.split(/\s+/)
  const matched = words(
    [
      ...page.locations.map((location) => content[location] ?? ''),
      ...metaFields.map((field) => page.meta[field] ?? ''),
    ].join(' '),
  )
  const terms = words(query)
  const found = terms.map((term) => matched.filter((word) => resembles(word, term)))
  if (found.some((forms) => !forms.length)) return undefined
  return { page, terms: [...new Set([...terms, ...found.flat()])] }
}

async function searchGroup(pagefind: Pagefind, query: string, filters: Filters, weight: number) {
  const { results } = await pagefind.search(query, { filters })
  return results.map((result) => ({ result, score: result.score * weight }))
}

/** The reader's own language always comes before texts served from another. */
export async function searchSite(pagefind: Pagefind, query: string): Promise<SearchHit[]> {
  const tiers = await Promise.all(
    ['own', 'served'].map(async (tier) => {
      const [posts, finds] = await Promise.all([
        searchGroup(pagefind, query, { tier, not: { kind: 'find' } }, 1),
        searchGroup(pagefind, query, { tier, kind: 'find' }, FIND_WEIGHT),
      ])
      return [...posts, ...finds].sort((a, b) => b.score - a.score)
    }),
  )
  const hits = await Promise.all(
    tiers
      .flat()
      .slice(0, MAX_RESULTS)
      .map(async ({ result }) => toHit(await result.data(), result.matchedMetaFields ?? [], query)),
  )
  return hits.filter((hit) => hit !== undefined)
}

export interface CardLabels {
  /** By kind: `blog`, `note`, `find`. */
  types: Record<string, string>
  durationSuffix: string
}

/** The sections with the most matches, in reading order. */
function bestSections({ sub_results: sections }: PagefindPage) {
  const best = new Set(
    [...sections].sort((a, b) => b.locations.length - a.locations.length).slice(0, MAX_SECTIONS),
  )
  return sections.filter((section) => best.has(section))
}

/** The inside of a result card; every piece of document text is escaped. */
export function resultCardHtml({ page, terms }: SearchHit, locale: string, labels: CardLabels) {
  const filter = (name: string) => page.filters[name]?.[0] ?? ''
  const lang = filter('lang')
  const languageTag =
    lang && lang !== locale
      ? `<span class="search-result-lang-tag">${escapeHtml(lang.toUpperCase())}</span>`
      : ''
  const title = `<a class="search-result-link" href="${escapeHtml(page.url)}">${highlighted(page.meta.title ?? '', terms)}</a>`

  const sections = bestSections(page)
  const snippets = sections.length
    ? sections.map(({ title, url, excerpt }) => ({
        heading: url.includes('#')
          ? `<a class="search-result-section" href="${escapeHtml(url)}">${highlighted(title, terms)}</a>`
          : '',
        excerpt,
      }))
    : [{ heading: '', excerpt: page.excerpt }]
  const snippetsHtml = snippets
    .map(
      ({ heading, excerpt }, index) =>
        `${heading}<span class="search-result-snippet${index === snippets.length - 1 ? ' is-last' : ''}">${excerpt}</span>`,
    )
    .join('<span class="search-snippet-divider"></span>')

  const date = filter('date') ? formatDate(filter('date'), true, locale) : ''
  const duration = filter('duration') ? `${filter('duration')} ${labels.durationSuffix}` : ''
  const type = labels.types[filter('kind')] || ''
  // The type label closes the meta line; "· " only when something precedes it.
  const typeMeta = type
    ? `<span class="search-result-type">${date || duration ? '· ' : ''}${escapeHtml(type)}</span>`
    : ''
  const meta = `${date ? `<span>${escapeHtml(date)}</span>` : ''}${duration ? `<span>· ${escapeHtml(duration)}</span>` : ''}${typeMeta}`

  return `<span class="search-result-header"><span class="search-result-title">${languageTag}${title}</span></span><span class="search-result-snippets">${snippetsHtml}</span><span class="search-result-meta">${meta}</span>`
}
