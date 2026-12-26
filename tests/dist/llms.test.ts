/** Check that llms.txt links to published pages and feeds. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getFeedName, supportedLocales } from '../../src/locales/config.ts'
import { siteOrigin } from '../../src/utils/site.ts'
import { exists, read } from './load.ts'

const text = read('llms.txt')
const links = [...text.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)].map((match) => match[1])

test('llms.txt: includes every home and feed, with no duplicate links', () => {
  assert.equal(new Set(links).size, links.length)
  for (const locale of supportedLocales) {
    const feed = getFeedName(locale)
    for (const path of [locale, `${feed}.xml`, `${feed}.json`])
      assert.ok(links.includes(`${siteOrigin}/${path}`), `Missing ${path}`)
  }
})

test('llms.txt: internal links point to indexed pages or built feeds', () => {
  const sitemap = read('sitemap.xml')
  for (const link of links) {
    const url = new URL(link)
    if (url.origin !== siteOrigin) continue
    if (/\.(?:xml|json|atom)$/.test(url.pathname))
      assert.ok(exists(url.pathname), `${link}: no feed built`)
    else assert.ok(sitemap.includes(`<loc>${link}</loc>`), `${link}: not in the sitemap`)
  }
})
