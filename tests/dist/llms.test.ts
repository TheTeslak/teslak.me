/** Check that llms.txt links to published pages and feeds. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getFeedName, supportedLocales } from '../../src/locales/config.ts'
import { siteOrigin } from '../../src/utils/site.ts'
import { exists, read } from './load.ts'

const text = exists('llms.txt') ? read('llms.txt') : ''
const links = [...text.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)].map((match) => match[1])

test('llms.txt: includes every home and feed, with no duplicate links', () => {
  assert.equal(new Set(links).size, links.length)
  for (const locale of supportedLocales) {
    const feed = getFeedName(locale)
    for (const path of [locale, `${feed}.xml`, `${feed}.json`])
      assert.ok(links.includes(`${siteOrigin}/${path}`), `Missing ${path}`)
  }
})

test('llms.txt: every page link is absolute, emitted and in the sitemap', () => {
  const sitemap = read('sitemap.xml')
  const pages = links.filter((link) => !/\.(?:xml|json|atom)$/.test(link))
  assert.ok(pages.length > 0)
  for (const link of pages) {
    assert.ok(link.startsWith(`${siteOrigin}/`), `${link}: not absolute`)
    const path = new URL(link).pathname
    assert.ok(exists(`${path}.html`) || exists(`${path}/index.html`), `${link}: no page built`)
    assert.ok(sitemap.includes(`<loc>${link}</loc>`), `${link}: not in the sitemap`)
  }
})

test('llms.txt: every feed link is a built feed', () => {
  const feeds = links.filter((link) => /\.(?:xml|json|atom)$/.test(link))
  assert.ok(feeds.length > 0)
  for (const link of feeds) assert.ok(exists(new URL(link).pathname), `${link}: no feed built`)
})
