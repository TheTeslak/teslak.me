/** Compound articles in the content model: which parts are read together, and what a list shows. */
import type { ContentSource } from '../../src/content-model/record.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { toRecords } from '../../src/content-model/record.ts'
import { buildSite } from '../../src/content-model/site.ts'
import { articleSchema } from '../../src/utils/content-schema.ts'

function article(slug: string, date: string, extra: Record<string, unknown> = {}): ContentSource {
  const data = articleSchema.parse({ title: slug, date, lang: 'en', ...extra })
  const file = `src/content/articles/en/${slug}.md`
  return { collection: 'articles', locale: 'en', slug, data, body: 'Text.', file }
}
const siteOf = (...sources: ContentSource[]) => buildSite(toRecords(sources))
const slugs = (list: readonly { slug: string }[] = []) => list.map((record) => record.slug)

test('a list has one entry for the whole, dated by its newest published part', () => {
  const site = siteOf(
    article('whole', '2026-01-01', { parts: ['one', 'two', 'later'] }),
    article('one', '2026-01-02', { updated: '2026-06-01' }),
    article('two', '2026-03-01', { type: 'note' }),
    article('later', '2026-05-01', { draft: true }),
    article('other', '2026-02-01'),
  )
  const list = site.listFor('en', 'blog')
  // March for the new part: the June edit of an old one does not raise it.
  assert.deepEqual(slugs(list), ['whole', 'other'])
  assert.equal(list[0].listedAt?.toISOString().slice(0, 10), '2026-03-01')
  assert.deepEqual(slugs(list[0].parts), ['one', 'two'])
  assert.deepEqual(slugs(site.listFor('en', 'note')), [])
  assert.equal(site.compoundFor('later', 'en'), undefined, 'a draft part is previewed alone')
  assert.equal(site.compoundFor('one', 'fr')?.parts[0].path, '/fr/one')
})

test('parts no page could show stop the build', () => {
  const part = article('one', '2026-01-02')
  const whole = (slug: string, parts: string[]) => article(slug, '2026-01-01', { parts })
  assert.throws(() => siteOf(whole('whole', ['missing'])), /"missing" is not an article/)
  assert.throws(() => siteOf(whole('a', ['one']), whole('b', ['one']), part), /already belongs/)
  assert.throws(() => siteOf(whole('a', ['b']), whole('b', ['one']), part), /parts of its own/)
})
