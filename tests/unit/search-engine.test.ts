/**
 * Site search without a browser (src/search/engine.ts): the order of results,
 * which Pagefind matches are kept, and the escaping of a result card.
 */
import type { Pagefind, PagefindPage } from '../../src/search/engine.ts'
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { highlighted, resultCardHtml, searchSite } from '../../src/search/engine.ts'

interface Entry {
  url: string
  score?: number
  tier?: 'own' | 'served'
  kind?: 'blog' | 'note' | 'find'
  title?: string
  /** The words of the text; all of them count as matched. */
  matched?: string
  matchedMetaFields?: string[]
}

function page({ url, title = url, matched = '', tier = 'own', kind = 'blog' }: Entry) {
  return {
    url,
    raw_content: matched,
    excerpt: matched,
    meta: { title },
    filters: { tier: [tier], kind: [kind], lang: ['en'] },
    locations: matched ? matched.split(' ').map((_, index) => index) : [],
    sub_results: [],
  } satisfies PagefindPage
}

function pagefindWith(entries: Entry[]): Pagefind {
  const nothing = async () => {}
  return {
    options: nothing,
    init: nothing,
    destroy: nothing,
    search: async (_query, { filters }) => ({
      results: entries
        .filter(
          ({ tier = 'own', kind = 'blog' }) =>
            tier === filters.tier &&
            (!filters.kind || kind === filters.kind) &&
            kind !== filters.not?.kind,
        )
        .map((entry) => ({
          score: entry.score ?? 1,
          matchedMetaFields: entry.matchedMetaFields,
          data: async () => page(entry),
        })),
    }),
  }
}

const urls = async (query: string, entries: Entry[]) =>
  (await searchSite(pagefindWith(entries), query)).map((hit) => hit.page.url)

describe('order', () => {
  test('the reader’s language comes first, however well another text matches', async () => {
    const entries: Entry[] = [
      { url: 'served', tier: 'served', score: 50, matched: 'garden' },
      { url: 'own', score: 1, matched: 'garden' },
    ]
    assert.deepEqual(await urls('garden', entries), ['own', 'served'])
  })

  test('a find ranks below a post of equal relevance, above a much weaker one', async () => {
    const entries: Entry[] = [
      { url: 'weak', score: 1, matched: 'lamp' },
      { url: 'find', kind: 'find', score: 5, matched: 'lamp' },
      { url: 'post', score: 5, matched: 'lamp' },
    ]
    assert.deepEqual(await urls('lamp', entries), ['post', 'find', 'weak'])
  })
})

describe('matches Pagefind made by shortening the query', () => {
  const kept = async (query: string, matched: string) =>
    (await urls(query, [{ url: 'x', matched }])).length === 1

  test('unrelated words are dropped', async () => {
    assert.equal(await kept('captcha', 'C++'), false)
    assert.equal(await kept('amp', 'a a a'), false)
    assert.equal(await kept('garden captcha', 'garden C++'), false)
  })

  test('word forms, prefixes, late typos and accents are kept', async () => {
    assert.ok(await kept('языками', 'языке'))
    assert.ok(await kept('rob', 'robot'))
    assert.ok(await kept('accesibility', 'accessibility'))
    assert.ok(await kept('cafe', 'Café,'))
    assert.ok(await kept('C++', 'C++'))
  })

  test('a match in the title alone is kept', async () => {
    const entry: Entry = { url: 'x', title: 'Robophobia', matchedMetaFields: ['title'] }
    assert.deepEqual(await urls('robophobia', [entry]), ['x'])
  })
})

describe('result card', () => {
  test('a match inside an entity the escaping produced is not highlighted', () => {
    assert.equal(highlighted('Tom & amp', ['amp']), 'Tom &amp; <mark>amp</mark>')
  })

  test('titles are escaped, and sections link to their heading', () => {
    const html = resultCardHtml(
      {
        page: {
          ...page({ url: '/ru/x', title: '<img src=x>' }),
          sub_results: [
            { title: '<img src=x>', url: '/ru/x', excerpt: 'top', locations: [1] },
            { title: '<b>Part</b>', url: '/ru/x#part', excerpt: 'in part', locations: [9] },
          ],
        },
        terms: [],
      },
      'ru',
      { types: { blog: 'Articles' }, durationSuffix: 'min' },
    )
    assert.doesNotMatch(html, /<img|<b>/)
    assert.match(html, /href="\/ru\/x#part">&lt;b&gt;Part/)
    assert.match(html, /search-result-lang-tag">EN</)
  })
})
