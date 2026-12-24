/**
 * The built lists against the records (`src/content-model/from-fs.ts`).
 *
 * Pages and the Node scripts read the same records, so this checks the step
 * after them: that the templates list what the model returns, which is also
 * what the feeds, the sitemap and the search index were built from.
 *
 * Sets, not sequences: two posts of the same date may sit in either order.
 * (The SEO gate, tests/dist/seo.test.ts, deliberately re-derives its
 * expectations without this model; this file is the model's own check.)
 */
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { loadSite } from '../../src/content-model/from-fs.ts'
import { getFeedName, localeConfig, supportedLocales } from '../../src/locales/config.ts'
import { mailAnchor } from '../../src/utils/contacts.ts'
import { getFindPath } from '../../src/utils/find-path.ts'
import { CUSTOM_TAG_RE } from '../unit/markdown/render.ts'
import { attr, htmlPages, page, read, selectAll, sourcePagesUsing, violations } from './load.ts'

const site = await loadSite()

function hrefs(name: string, selector: string) {
  return selectAll(selector, page(name))
    .map((node) => attr(node, 'href'))
    .filter((href): href is string => !!href)
    .sort()
}

test('no raw component tag, attributify attribute or image option reaches a page', () => {
  const v = violations()
  for (const name of htmlPages) {
    const html = read(name)
    const raw = CUSTOM_TAG_RE.exec(html) ?? /\sflex="~|<span op\d|data-popover-paragraph/.exec(html)
    v.check(!raw, `${name}: raw "${raw?.[0]}"`)
    for (const img of selectAll('img[alt]', page(name)))
      v.check(!attr(img, 'alt')!.includes('|'), `${name}: image options leaked into alt`)
  }
  v.assertNone()
})

test('article actions link to the contact address and RSS without JavaScript', () => {
  const v = violations()
  for (const { path, locale } of site.allRoutes()) {
    const links = hrefs(`${path.slice(1)}.html`, '.article-actions > a[href]')
    v.check(links.includes(`/${locale}#${mailAnchor}`), `${path}: missing contact link`)
    v.check(links.includes(`/${getFeedName(locale)}.xml`), `${path}: missing RSS link`)
  }
  v.assertNone()
})

describe('content model: built lists match the from-fs records', () => {
  test('/articles and /notes list exactly the records listFor returns', () => {
    const v = violations()
    for (const locale of supportedLocales) {
      for (const [file, kind] of [
        ['articles.html', 'blog'],
        ['notes.html', 'note'],
      ] as const) {
        const built = hrefs(`${locale}/${file}`, 'ul.post-list a.post-link')
        const expected = site
          .listFor(locale, kind)
          .map((record) => record.data.redirect || record.path)
          .sort()
        v.check(
          JSON.stringify(built) === JSON.stringify(expected),
          `${locale}/${file}: built ${JSON.stringify(built)}, records ${JSON.stringify(expected)}`,
        )
      }
    }
    v.assertNone()
  })

  // The one number on the site that depends on every article. A page reused from
  // Astro's content cache keeps the old one, which is why the build forces a
  // fresh render.
  test('<TranslationStats> shows the percentages of the current articles', () => {
    const v = violations()
    const articles = site.records.filter((r) => r.collection === 'articles' && r.visible)
    const total = new Set(articles.map((record) => record.slug)).size
    const expected = Object.fromEntries(
      supportedLocales.map((locale) => {
        const translated = articles.filter((record) => record.locale === locale).length
        return [localeConfig[locale].nativeName, `${Math.round((translated / total) * 100)}%`]
      }),
    )
    let pages = 0
    for (const name of htmlPages) {
      const rows = selectAll('[data-translation-stats] > a', page(name))
      if (!rows.length) continue
      pages++
      const shown = Object.fromEntries(
        rows.map((row) => /^(.+) \((\d+%)\)$/.exec(attr(row, 'aria-label') ?? '')?.slice(1) ?? []),
      )
      for (const [language, percentage] of Object.entries(expected))
        v.check(
          shown[language] === percentage,
          `${name}: ${language} ${shown[language]}, articles say ${percentage}`,
        )
    }
    assert.ok(pages > 0 || !sourcePagesUsing('<TranslationStats').length, 'no page renders it')
    v.assertNone()
  })

  test('/finds lists exactly the internal finds listFor returns', () => {
    const v = violations()
    for (const locale of supportedLocales) {
      const built = hrefs(`${locale}/finds.html`, 'a[href]').filter((href) =>
        href.startsWith(`/${locale}/finds/`),
      )
      const expected = site
        .listFor(locale, 'find')
        .map((record) => getFindPath(locale, record.slug))
        .sort()
      v.check(
        JSON.stringify([...new Set(built)]) === JSON.stringify(expected),
        `${locale}/finds.html: built ${JSON.stringify(built)}, records ${JSON.stringify(expected)}`,
      )
    }
    assert.ok(site.records.length > 0)
    v.assertNone()
  })
})
