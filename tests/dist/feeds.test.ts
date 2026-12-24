/**
 * The feeds (scripts/rss.ts): six locales × RSS, Atom, JSON. A feed reader
 * gets plain HTML — no raw custom tags, no interactive replacements — and
 * every link or image in it is absolute.
 */
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { finds as externalFinds, externalFindsLang } from '../../src/data/finds.ts'
import { getLanguageTag, supportedLocales } from '../../src/locales/config.ts'
import { CUSTOM_TAG_RE, FEED_INTERACTIVE_RE } from '../unit/markdown/render.ts'
import { attr, exists, parseFragment, read, selectAll, violations } from './load.ts'

const feeds = supportedLocales.flatMap((locale) =>
  ['xml', 'atom', 'json'].map((ext) => `feed${locale === 'en' ? '' : `-${locale}`}.${ext}`),
)

/** The HTML bodies of every entry of a feed. */
function entryBodies(path: string): string[] {
  const text = read(path)
  if (path.endsWith('.json'))
    return (JSON.parse(text).items as { content_html?: string }[]).map((i) => i.content_html ?? '')
  const tag = path.endsWith('.atom') ? 'content' : 'content:encoded'
  return [
    ...text.matchAll(new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></${tag}>`, 'g')),
  ].map((match) => match[1])
}

describe('feeds', () => {
  test('all eighteen feeds exist and carry entries', () => {
    const v = violations()
    for (const path of feeds) {
      if (!exists(path)) {
        v.add(`${path}: missing`)
        continue
      }
      v.check(entryBodies(path).length > 0, `${path}: no entry bodies`)
    }
    v.assertNone()
  })

  test('no raw custom tag and no interactive markup reaches a feed', () => {
    const v = violations()
    for (const path of feeds.filter(exists))
      for (const pattern of [CUSTOM_TAG_RE, FEED_INTERACTIVE_RE, /data-photo-collection/])
        v.check(!pattern.test(read(path)), `${path}: ${pattern.exec(read(path))?.[0]}`)
    v.assertNone()
  })

  test('every link and image in a feed body is absolute', () => {
    const v = violations()
    for (const path of feeds.filter(exists)) {
      for (const body of entryBodies(path)) {
        for (const node of selectAll('[href], [src]', parseFragment(body))) {
          const value = attr(node, 'href') ?? attr(node, 'src') ?? ''
          v.check(
            /^(?:https?:|mailto:|#|data:)/.test(value),
            `${path}: relative URL "${value}" in an entry`,
          )
        }
      }
    }
    v.assertNone()
  })

  // An external find is a link to someone else's page; everything else is here.
  test('item links point at this origin, except external finds', () => {
    const external = new Map(externalFinds.map((find) => [`urn:teslak:find:${find.id}`, find.url]))
    for (const locale of supportedLocales) {
      const suffix = locale === 'en' ? '' : `-${locale}`
      const json = JSON.parse(read(`feed${suffix}.json`))
      assert.equal(json.feed_url, `https://teslak.me/feed${suffix}.json`)
      for (const item of json.items) {
        const link = external.get(item.id)
        if (link) assert.equal(item.url, new URL(link).href, `${item.id}: link`)
        else assert.match(item.url, /^https:\/\/teslak\.me\//, `${item.id}: link`)
      }
    }
  })

  // A find is written in one language whichever feed carries it; only its link
  // follows the reader's locale.
  test('an item declares the language of its own text, not the feed’s', () => {
    const external = new Set(externalFinds.map((find) => `urn:teslak:find:${find.id}`))
    const v = violations()
    for (const locale of supportedLocales) {
      const suffix = locale === 'en' ? '' : `-${locale}`
      const feedTag = getLanguageTag(locale)
      const json = JSON.parse(read(`feed${suffix}.json`))
      const itemTags = new Map<string, string>()
      for (const item of json.items as { id: string; language: string }[]) {
        itemTags.set(item.id, item.language)
        if (external.has(item.id))
          v.check(
            item.language === getLanguageTag(externalFindsLang),
            `feed${suffix}.json: ${item.id} declares ${item.language}`,
          )
        else if (!item.id.startsWith('urn:teslak:find:'))
          v.check(
            item.language === feedTag,
            `feed${suffix}.json: ${item.id} declares ${item.language}`,
          )
      }
      // Atom: an entry in another language than the feed says so; the rest inherit.
      const atom = read(`feed${suffix}.atom`)
      v.check(
        atom.includes(`<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${feedTag}">`),
        `feed${suffix}.atom: feed language`,
      )
      const entries = [
        ...atom.matchAll(
          /<entry(?: xml:lang="([^"]+)")?>\s*<title[^>]*>[\s\S]*?<id>([^<]+)<\/id>/g,
        ),
      ]
      v.check(
        entries.length === itemTags.size,
        `feed${suffix}.atom: ${entries.length} entries read, ${itemTags.size} expected`,
      )
      for (const [, lang, id] of entries) {
        const expected = itemTags.get(id)
        v.check(expected !== undefined, `feed${suffix}.atom: ${id} not in the JSON feed`)
        v.check(
          (lang ?? feedTag) === expected,
          `feed${suffix}.atom: ${id} declares ${lang ?? feedTag}, JSON says ${expected}`,
        )
      }
    }
    v.assertNone()
  })

  test('every dated external find is in every locale feed, keyed by its id', () => {
    const dated = externalFinds
      .filter((find) => find.date)
      .map((find) => `urn:teslak:find:${find.id}`)
    assert.ok(dated.length > 0, 'no dated external finds')
    for (const locale of supportedLocales) {
      const suffix = locale === 'en' ? '' : `-${locale}`
      const ids = new Set(
        JSON.parse(read(`feed${suffix}.json`)).items.map((item: { id: string }) => item.id),
      )
      for (const id of dated) assert.ok(ids.has(id), `feed${suffix}.json: ${id} missing`)
    }
  })
})
