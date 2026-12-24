/** The search index holds exactly the pages the content model calls visible. */
import type { PagefindPage } from '../../src/search/engine.ts'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { loadSite } from '../../src/content-model/from-fs.ts'
import { distPath, files } from './load.ts'

const site = await loadSite()
const indexed = new Map(
  files('pagefind/fragment/*').map((file) => {
    const text = gunzipSync(readFileSync(distPath(file))).toString('utf8')
    const page = JSON.parse(text.slice(text.indexOf('{'))) as PagefindPage
    return [page.url, { ...page, index: basename(file).split('_')[0] }]
  }),
)

test('visible pages are indexed for the locale they are served in; hidden ones are not', () => {
  const expected = site.allRoutes().filter((route) => route.record.visible)
  assert.deepEqual([...indexed.keys()].sort(), expected.map((route) => route.path).sort())
  for (const route of expected) {
    const page = indexed.get(route.path)!
    assert.equal(page.index, route.locale, route.path)
    assert.deepEqual(page.filters.tier, [route.isFallback ? 'served' : 'own'], route.path)
  }
})
