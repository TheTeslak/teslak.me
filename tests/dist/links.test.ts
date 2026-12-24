/**
 * Links in the built site: every same-origin link and image resolves, and feed
 * discovery is absolute and complete.
 */
import { describe, test } from 'node:test'
import { getFeedName, supportedLocales } from '../../src/locales/config.ts'
import { localeAliases } from '../../src/locales/redirects.ts'
import { attr, files, htmlPages, page, read, select, selectAll, violations } from './load.ts'

const siteOrigin = 'https://teslak.me'

/**
 * Paths a same-origin link may target: emitted files, `_redirects` sources and
 * neutral addresses, which the worker sends to a page every locale has.
 */
const linkTargets = (() => {
  const targets = new Set<string>()
  for (const file of files('**/*')) {
    targets.add(`/${file}`)
    if (file.endsWith('.html')) targets.add(`/${file.replace(/(?:index)?\.html$/, '')}`)
  }
  for (const line of (files('_redirects').length ? read('_redirects') : '').split('\n')) {
    const source = line.trim().split(/\s+/)[0]
    if (source?.startsWith('/')) targets.add(source)
  }
  for (const path of localeAliases.keys()) targets.add(path)
  for (const file of files('en/**/*.html')) {
    const path = file.replace(/^en|\.html$/g, '')
    if (supportedLocales.every((locale) => targets.has(`/${locale}${path}`))) targets.add(path)
  }
  return targets
})()

describe('links', () => {
  test('every alias lands on a page in all six locales', () => {
    const v = violations()
    for (const suffix of new Set(localeAliases.values()))
      for (const locale of supportedLocales)
        v.check(
          files(`${locale}${suffix}.html`).length === 1,
          `/${locale}${suffix} was not emitted`,
        )
    v.assertNone()
  })

  // The worker lets both win, so an article with such a slug would lose its
  // address without a locale.
  test('no root file or _redirects rule hides a page of the same name', () => {
    const v = violations()
    const rules = read('_redirects')
      .split('\n')
      .map((line) => line.trim().split(/\s+/)[0])
    const taken = new Set([
      ...rules,
      ...files('*').map((file) => `/${file.replace(/\.html$/, '')}`),
    ])
    for (const locale of supportedLocales)
      for (const file of files(`${locale}/**/*.html`)) {
        const path = file.slice(locale.length).replace(/\.html$/, '')
        if (path !== '/404') v.check(!taken.has(path), `${path} is not /${locale}${path}`)
      }
    v.assertNone()
  })

  test('every same-origin <a href> resolves to an emitted file or a redirect', () => {
    const v = violations()
    for (const name of htmlPages) {
      for (const anchor of selectAll('a[href]', page(name))) {
        const url = new URL(attr(anchor, 'href')!, `${siteOrigin}/${name}`)
        if (url.origin !== siteOrigin) continue
        const path = decodeURI(url.pathname).replace(/\/$/, '') || '/'
        v.check(linkTargets.has(path), `${name}: links to ${path}, which the build did not emit`)
      }
    }
    v.assertNone()
  })

  // Includes what the photo viewer opens (`data-photo-full`): a photo or an
  // image variant nobody synced fails here instead of on a reader's phone.
  test('every same-origin image a page names was emitted', () => {
    const v = violations()
    for (const name of htmlPages) {
      for (const img of selectAll('img', page(name))) {
        const urls = [
          attr(img, 'src'),
          attr(img, 'data-photo-full'),
          ...(attr(img, 'srcset') ?? '').split(',').map((item) => item.trim().split(/\s+/)[0]),
        ]
        for (const value of urls) {
          if (!value || value.startsWith('data:')) continue
          const url = new URL(value, `${siteOrigin}/${name}`)
          if (url.origin !== siteOrigin) continue
          const path = decodeURIComponent(url.pathname)
          v.check(linkTargets.has(path), `${name}: <img> names ${path}, which was not emitted`)
        }
      }
    }
    v.assertNone()
  })

  test('feed discovery links point to the built Atom, RSS and JSON feeds', () => {
    const v = violations()
    for (const locale of supportedLocales) {
      const hrefs = selectAll(
        'link[rel="alternate"][type^="application/"]',
        page(`${locale}/now.html`),
      ).map((node) => attr(node, 'href'))
      for (const ext of ['atom', 'xml', 'json']) {
        const path = `/${getFeedName(locale)}.${ext}`
        v.check(hrefs.includes(siteOrigin + path), `${locale}/now: missing ${path}`)
        v.check(linkTargets.has(path), `${path}: not emitted`)
      }
    }
    v.assertNone()
  })

  test('the language menu methodology link lands on a real heading', () => {
    const v = violations()
    for (const locale of supportedLocales) {
      const link = selectAll('a[href]', page(`${locale}.html`))
        .map((node) => attr(node, 'href')!)
        .find((href) => /^\/[a-z]{2}\/no-single-language#/.test(href))
      if (!link) {
        v.add(`${locale}: language menu lost the methodology link`)
        continue
      }
      const [path, hash] = link.split('#')
      v.check(
        select(`h2[id="${hash}"]`, page(`${path.slice(1)}.html`)),
        `${locale}: #${hash} matches no heading in ${path}`,
      )
    }
    v.assertNone()
  })
})
