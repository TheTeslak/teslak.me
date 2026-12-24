/** The content model over the same files the site, feeds and search index read. */
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { loadRecords } from '../../src/content-model/from-fs.ts'
import { buildSite } from '../../src/content-model/site.ts'
import { supportedLocales } from '../../src/locales/config.ts'
import {
  isPostEligible,
  isPostIndexable,
  isPostRoutable,
  isPostVisible,
} from '../../src/utils/post-visibility.ts'

const records = await loadRecords()
const site = buildSite(records)

describe('content model: from-fs records', () => {
  // post-visibility.test.ts covers the policy itself.
  test('records carry the visibility flags from their frontmatter', () => {
    assert.ok(records.length > 0)
    for (const record of records) {
      const { data, file } = record
      assert.equal(record.visible, isPostVisible(data), `${file}: visible`)
      assert.equal(record.routable, isPostRoutable(data), `${file}: routable`)
      assert.equal(record.indexable, isPostIndexable(data), `${file}: indexable`)
      assert.equal(record.eligible, isPostEligible(data), `${file}: eligible`)
    }
  })

  test('locale sets follow from the policy of the translations', () => {
    for (const record of records) {
      const label = `${record.collection}/${record.id}`
      const translations = site.bySlug(record.collection, record.slug)
      assert.ok(
        record.servedLocales.includes(record.locale),
        `${label}: not served in its own locale`,
      )
      assert.ok(record.pageLocales.includes(record.locale), `${label}: no page in its own locale`)
      // A locale with its own file is never served by another translation.
      for (const other of translations)
        if (other !== record)
          assert.ok(!record.servedLocales.includes(other.locale), `${label}: shadows ${other.id}`)
      // Hidden translations never spread to other locales.
      if (!record.routable) assert.deepEqual(record.servedLocales, [record.locale], label)
      assert.deepEqual(
        record.availableLocales,
        translations.filter((other) => other.indexable).map((other) => other.locale),
        `${label}: hreflang locales`,
      )
      for (const locale of record.servedLocales)
        assert.ok(
          record.pageLocales.includes(locale),
          `${label}: served in ${locale} without a page`,
        )
    }
  })

  test('lists: visible, of their kind, one per slug, readable in the locale', () => {
    for (const locale of supportedLocales) {
      for (const kind of ['blog', 'note'] as const) {
        const list = site.listFor(locale, kind)
        const slugs = list.map((record) => record.slug)
        assert.equal(new Set(slugs).size, slugs.length, `${locale}/${kind}: a slug twice`)
        for (const record of list) {
          const label = `${locale}/${kind}: ${record.id}`
          assert.equal(record.collection, 'articles', label)
          assert.ok(record.visible, `${label} is not visible`)
          assert.ok(record.data.type.split('+').includes(kind), `${label} is not a ${kind}`)
          assert.ok(record.servedLocales.includes(locale), `${label} is not served here`)
          assert.equal(record.path, `/${locale}/${record.slug}`, label)
        }
        const dates = list.map(({ listedAt, data }) => (listedAt ?? data.date)?.getTime() ?? 0)
        assert.deepEqual(
          dates,
          [...dates].sort((a, b) => b - a),
          `${locale}/${kind}: not newest first`,
        )
      }
      for (const record of site.listFor(locale, 'find')) {
        assert.equal(record.collection, 'finds')
        assert.ok(record.visible, `${locale}/find: ${record.id} is not visible`)
      }
    }
  })

  test('routes: one page per physical file and alias, each locale once per slug', () => {
    for (const collection of ['articles', 'finds'] as const) {
      const routes = site.routes(collection)
      const keys = routes.map((route) => `${route.locale}/${route.slug}`)
      assert.equal(new Set(keys).size, keys.length, `${collection}: a page emitted twice`)
      for (const route of routes) {
        assert.ok(
          route.record.pageLocales.includes(route.locale),
          `${collection}/${route.locale}/${route.slug}`,
        )
        if (route.isFallback) {
          assert.ok(route.record.routable, `${route.record.id} spread while hidden`)
          assert.equal(route.fallbackSourceLocale, route.record.locale)
        }
      }
    }
  })

  // Every decision about a page is on its route: where it is served, what it
  // stands for, whether it is indexed and whether training crawlers may read it.
  test('routes: path, canonical, indexing and training follow from the record', () => {
    for (const route of site.allRoutes()) {
      const at = `${route.collection}/${route.locale}/${route.slug}`
      const finds = route.collection === 'finds'
      assert.equal(
        route.path,
        finds ? `/${route.locale}/finds/${route.slug}` : `/${route.locale}/${route.slug}`,
        at,
      )
      assert.equal(route.canonicalPath, route.record.path, `${at}: canonical`)
      assert.equal(route.canonicalPath === route.path, !route.isFallback, `${at}: alias canonical`)
      assert.equal(route.indexable, !route.isFallback && route.record.indexable, `${at}: indexable`)
      assert.equal(route.openToTraining, route.record.data.open === true, `${at}: open`)
    }
  })
})
